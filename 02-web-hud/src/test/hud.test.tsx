import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearStoredSession, CoreOfflineError, hudApi } from "../api/client";
import App from "../App";

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json;charset=UTF-8",
      ...headers,
    },
  });
}

describe("02-web-hud Sprint 5B", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearStoredSession();
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it("exibe estado nucleo offline quando /api/health falha e permite reconexao", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    render(<App />);

    expect(await screen.findByText(/Nucleo offline \(modo B1 local\)/i)).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Reconectar/i }));

    await waitFor(() => {
      expect(screen.getByText(/Nucleo online/i)).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("permite login JWT em sessionStorage, troca tema das personas e trata sensitive=true com sucesso e bloqueio 503", async () => {
    let askCount = 0;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/health")) {
        return jsonResponse({ ok: true });
      }
      if (url.endsWith("/api/auth/login")) {
        return jsonResponse({
          token: "jwt-token-test-123",
          tokenType: "Bearer",
          expiresInSeconds: 3600,
          username: "daniel",
        });
      }
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "IDLE", online: true, lastSeen: "2026-12-06T21:00:00Z" }],
          serverTimeCuiaba: "2026-12-06T17:00:00-04:00",
          providers: [
            {
              providerName: "google:gemini-3.5-flash-lite",
              tier: "FREE_POOL",
              dailyTokenLimit: null,
              dailyTokenLimitInformed: false,
              tokensUsedToday: 0,
              dailyRequestLimit: 500,
              requestsUsedToday: 410,
              rpmLimit: 15,
              tpmLimit: 250000,
              status: "ACTIVE",
              resetAt: "2026-12-07T00:00:00Z",
              utilizationRatio: 0.82,
              burnRateAlert: true,
            },
          ],
        });
      }
      if (url.endsWith("/api/inbox")) {
        return jsonResponse([]);
      }
      if (url.endsWith("/api/conversations")) {
        return jsonResponse([]);
      }
      if (url.endsWith("/api/ask")) {
        askCount += 1;
        const body = JSON.parse(String(init?.body || "{}"));
        expect(body.sensitive).toBe(true);
        expect(body.persona).toBe("ULTRON");
        const headers = init?.headers as Record<string, string>;
        expect(headers["X-API-Key"]).toBeUndefined();

        if (askCount === 1) {
          return jsonResponse({
            conversationId: 10,
            persona: "ULTRON",
            provider: "ollama-qwen-7b",
            reply: "Fatura processada localmente sem vazar para nuvem.",
            tokensIn: 30,
            tokensOut: 14,
            latencyMs: 320,
            burnRateAlert: false,
            warning: null,
          });
        }
        return jsonResponse({ status: 503, error: "Service Unavailable" }, 503);
      }
      throw new Error("Unexpected fetch: " + url);
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Nucleo online/i);
    await user.type(screen.getByLabelText(/Operador/i), "daniel");
    await user.type(screen.getByLabelText(/Senha/i), "SenhaSegura#2026");
    await user.click(screen.getByRole("button", { name: /Entrar no HUD/i }));

    expect(await screen.findByText(/Canal Direto \/\/ JARVIS/i)).toBeInTheDocument();
    expect(window.localStorage.getItem("ultron_hud_session_v1")).toContain("jwt-token-test-123");

    // Troca tema para ULTRON
    await user.click(screen.getByRole("button", { name: "ULTRON" }));
    expect(screen.getByText(/U\.L\.T\.R\.O\.N\. \/\/ AUDITORIA EVOLUTIVA/i)).toBeInTheDocument();

    // Ativa dado sensivel e envia pergunta
    await user.click(screen.getByLabelText(/Dado sensivel \(somente local\)/i));
    await user.type(screen.getByPlaceholderText(/Enviar comando para ULTRON/i), "Analise fatura sigilosa");
    await user.click(screen.getByRole("button", { name: /Enviar/i }));

    expect(await screen.findByText(/Fatura processada localmente sem vazar para nuvem\./i)).toBeInTheDocument();
    expect(screen.getByText("ollama-qwen-7b")).toBeInTheDocument();

    // 2a chamada sensivel com worker offline (503) exibe aviso fail-closed sem fallback externo
    await user.type(screen.getByPlaceholderText(/Enviar comando para ULTRON/i), "Outro segredo");
    await user.click(screen.getByRole("button", { name: /Enviar/i }));
    expect(await screen.findByText(/Bloqueio fail-closed \(503\)/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();
  });

  it("executa Arena de Debate, registra Ignorar, exibe Cotas ADR-011 e gerencia Briefings e Inbox", async () => {
    window.sessionStorage.setItem(
      "ultron_hud_session_v1",
      JSON.stringify({ token: "jwt-valid", username: "daniel", expiresAtMs: Date.now() + 600_000 })
    );

    const overridesList: Array<Record<string, unknown>> = [];
    const inboxList: Array<{
      id: number;
      source: string;
      category: string;
      summary: string;
      dueDate: string | null;
      priority: string;
      acknowledged: boolean;
    }> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ username: "daniel", role: "ADMIN" });
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: false,
          nodes: [{ nodeName: "pc-cuiaba", state: "GAMING", online: true, lastSeen: "2026-12-06T21:55:00Z" }],
          serverTimeCuiaba: "2026-12-06T18:00:00-04:00",
          providers: [
            {
              providerName: "google:gemini-3.5-flash-lite",
              tier: "FREE_POOL",
              dailyTokenLimit: null,
              dailyTokenLimitInformed: false,
              tokensUsedToday: 120,
              dailyRequestLimit: 500,
              requestsUsedToday: 420,
              rpmLimit: 15,
              tpmLimit: 250000,
              status: "ACTIVE",
              resetAt: "2026-12-07T00:00:00Z",
              utilizationRatio: 0.84,
              burnRateAlert: true,
            },
          ],
        });
      }
      if (url.endsWith("/api/inbox") && (!init?.method || init.method === "GET")) {
        return jsonResponse(inboxList);
      }
      if (url.endsWith("/api/inbox") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        const item = {
          id: 31,
          source: "HUD",
          category: body.category,
          summary: body.summary,
          dueDate: null,
          priority: body.priority,
          acknowledged: false,
        };
        inboxList.unshift(item);
        return jsonResponse(item, 201);
      }
      if (url.endsWith("/api/inbox/31/ack") && init?.method === "POST") {
        inboxList[0].acknowledged = true;
        return jsonResponse(inboxList[0]);
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/overrides") && (!init?.method || init.method === "GET")) {
        return jsonResponse(overridesList);
      }
      if (url.endsWith("/api/overrides") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        const created = {
          id: 9,
          topic: body.topic,
          jarvisAdvice: body.jarvisAdvice,
          ultronWarning: body.ultronWarning,
          userChoice: body.userChoice,
          failedLater: false,
          createdAt: "2026-12-06T22:00:00Z",
        };
        overridesList.unshift(created);
        return jsonResponse(created, 201);
      }
      if (url.endsWith("/api/overrides/9/failed") && init?.method === "POST") {
        overridesList[0].failedLater = true;
        return jsonResponse(overridesList[0]);
      }
      if (url.endsWith("/api/debate")) {
        return jsonResponse({
          optionA: "Manter localhost com proxy Vite.",
          optionB: "Expor apenas via Tailscale Serve privado depois.",
          synthesis: "1) Localhost agora. 2) Tailscale Serve depois.",
          callsCount: 3,
          providersUsed: ["google:gemini-3.5-flash-lite"],
          totalTokensIn: 90,
          totalTokensOut: 60,
          burnRateAlert: false,
          warnings: [],
        });
      }
      if (url.endsWith("/api/integrations/telegram/status")) {
        return jsonResponse({
          enabled: true,
          configured: false,
          pollingEnabled: false,
          pollingActive: false,
          lastPollSuccessAt: null,
          lastError: null,
        });
      }
      if (url.endsWith("/api/briefings")) {
        return jsonResponse({
          briefings: [
            {
              id: 5,
              type: "MORNING",
              briefingDate: "2026-12-06",
              catchUp: true,
              summary: "Briefing matinal catch-up pronto.",
              generatedAt: "2026-12-06T15:00:00Z",
              acknowledged: false,
            },
          ],
          latest: {
            id: 5,
            type: "MORNING",
            briefingDate: "2026-12-06",
            catchUp: true,
            summary: "Briefing matinal catch-up pronto.",
            generatedAt: "2026-12-06T15:00:00Z",
            acknowledged: false,
          },
          serverTimeCuiaba: "2026-12-06T18:00:00-04:00",
        });
      }
      if (url.endsWith("/api/routines")) return jsonResponse([]);
      if (url.endsWith("/api/routines/today")) return jsonResponse({ dateCuiaba: "2026-12-06", routines: [] });
      if (url.endsWith("/api/backups")) return jsonResponse([]);
      throw new Error("Unexpected fetch: " + url);
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Canal Direto/i);
    await user.click(screen.getByRole("button", { name: /Arena Debate/i }));

    await user.type(screen.getByLabelText(/Ideia, arquitetura ou decisao/i), "Expor HUD no Plano B1");
    await user.click(screen.getByRole("button", { name: /Iniciar Debate Completo/i }));

    expect(await screen.findByText("Manter localhost com proxy Vite.")).toBeInTheDocument();
    expect(screen.getByText("Expor apenas via Tailscale Serve privado depois.")).toBeInTheDocument();
    expect(screen.getByText("1) Localhost agora. 2) Tailscale Serve depois.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Ignorar$/i }));
    expect(await screen.findByText(/Decisao ignorada registrada em user_overrides/i)).toBeInTheDocument();
    expect(screen.getAllByText("Expor HUD no Plano B1").length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole("button", { name: /Marcar falha posterior/i }));
    expect(await screen.findByText(/Falhou depois/i)).toBeInTheDocument();

    // Verifica painel de Cotas (dailyTokenLimitInformed: false nunca aparece como Ilimitado)
    await user.click(screen.getByRole("button", { name: /Cotas & PC/i }));
    expect(await screen.findByText(/Nao informado \(controle RPD\/TPM\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Burn >= 80%/i)).toBeInTheDocument();
    expect(screen.getByText(/GAMING · ONLINE/i)).toBeInTheDocument();

    // Verifica Briefings com CATCH-UP + criacao e ACK na Inbox
    await user.click(screen.getByRole("button", { name: /Briefings & Inbox/i }));
    expect(await screen.findByText(/CATCH-UP \/ ATRASADO/i)).toBeInTheDocument();
    expect(screen.getByText(/Briefing matinal catch-up pronto\./i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Descricao \(restrita ao banco local\)/i), "Revisar ponto TRAEL");
    await user.click(screen.getByRole("button", { name: /Adicionar na Inbox/i }));
    expect(await screen.findByText("Revisar ponto TRAEL")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^ACK$/i }));
    expect(await screen.findByText(/^ACK$/i)).toBeInTheDocument();
  });

  it("trata resposta HTML/502 do proxy sem JSON como CoreOfflineError", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("Bad Gateway", { status: 502, headers: { "Content-Type": "text/plain" } })
    );

    await expect(hudApi.checkHealth()).rejects.toBeInstanceOf(CoreOfflineError);
  });

  it("edita e restaura perfil do J.A.R.V.I.S., gerencia rotina diaria e exibe backups", async () => {
    window.sessionStorage.setItem(
      "ultron_hud_session_v1",
      JSON.stringify({ token: "jwt-valid", username: "daniel", expiresAtMs: Date.now() + 600_000 })
    );

    let jarvisProfile = {
      id: 1,
      slug: "jarvis",
      personaCode: "JARVIS",
      displayName: "J.A.R.V.I.S.",
      subtitle: "Mordomo Tecnico",
      accentTheme: "CYAN",
      systemPrompt: "Prompt padrao JARVIS",
      temperature: 0.3,
      maxOutputTokens: 1024,
      defaultComplexity: "NORMAL",
      sensitiveByDefault: false,
      tone: "Britanico",
      verbosity: "CONCISE",
      sarcasmLevel: "SURGICAL",
      addressing: "Senhor",
      userContext: "TRAEL e UNIC em Cuiaba",
      active: true,
      updatedAt: "2026-12-06T22:00:00Z",
    };

    const routinesList: Array<Record<string, unknown>> = [];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ username: "daniel", role: "ADMIN" });
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "IDLE", online: true, lastSeen: "2026-12-06T22:00:00Z" }],
          serverTimeCuiaba: "2026-12-06T18:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/inbox")) return jsonResponse([]);
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/personas")) return jsonResponse([jarvisProfile]);
      if (url.endsWith("/api/personas/jarvis") && init?.method === "PUT") {
        const body = JSON.parse(String(init.body));
        jarvisProfile = { ...jarvisProfile, ...body };
        return jsonResponse(jarvisProfile);
      }
      if (url.endsWith("/api/personas/jarvis/reset") && init?.method === "POST") {
        jarvisProfile = { ...jarvisProfile, displayName: "J.A.R.V.I.S.", temperature: 0.3 };
        return jsonResponse(jarvisProfile);
      }
      if (url.endsWith("/api/briefings")) {
        return jsonResponse({ briefings: [], latest: null, serverTimeCuiaba: "2026-12-06T18:00:00-04:00" });
      }
      if (url.endsWith("/api/routines") && (!init?.method || init.method === "GET")) {
        return jsonResponse(routinesList);
      }
      if (url.endsWith("/api/routines/today")) {
        return jsonResponse({ dateCuiaba: "2026-12-06", routines: routinesList });
      }
      if (url.endsWith("/api/routines") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        const created = {
          id: 77,
          ...body,
          createdAt: "2026-12-06T22:00:00Z",
          updatedAt: "2026-12-06T22:00:00Z",
        };
        routinesList.push(created);
        return jsonResponse(created, 201);
      }
      if (url.endsWith("/api/routines/77") && init?.method === "DELETE") {
        routinesList.splice(0, routinesList.length);
        return new Response(null, { status: 204 });
      }
      if (url.endsWith("/api/backups")) {
        return jsonResponse([
          {
            id: 1,
            backupDate: "2026-12-06",
            fileName: "ultron_2026-12-06.sql.gz",
            sizeBytes: 4085,
            remoteSynced: true,
            verifiedRestore: true,
            status: "SUCCESS",
            details: null,
            createdAt: "2026-12-06T07:00:00Z",
          },
        ]);
      }
      throw new Error("Unexpected fetch: " + url);
    });

    const user = userEvent.setup();
    render(<App />);

    await screen.findByText(/Canal Direto/i);

    await user.click(screen.getByRole("button", { name: /Perfil J\.A\.R\.V\.I\.S\./i }));
    const nameInput = await screen.findByLabelText(/Nome de Exibicao/i);
    await user.clear(nameInput);
    await user.type(nameInput, "J.A.R.V.I.S. Mk2");
    await user.click(screen.getByRole("button", { name: /Salvar Perfil/i }));
    expect(await screen.findByText(/Perfil J\.A\.R\.V\.I\.S\. Mk2 salvo no Postgres/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Restaurar Padrao/i }));
    expect(await screen.findByText(/restaurado para os padroes originais/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Briefings & Inbox/i }));
    expect(await screen.findByText("ultron_2026-12-06.sql.gz")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Compromisso da Rotina/i), "Ponto TRAEL 07:30");
    await user.click(screen.getByRole("button", { name: /Adicionar na Rotina/i }));
    expect(await screen.findByText("Ponto TRAEL 07:30")).toBeInTheDocument();

    await user.click(screen.getByLabelText(/Remover rotina Ponto TRAEL 07:30/i));
    await waitFor(() => {
      expect(screen.queryByText("Ponto TRAEL 07:30")).not.toBeInTheDocument();
    });
  });

  it("exibe Radar de Urgencia, transcreve audio Whisper, executa tools no chat e comprime memoria", async () => {
    window.sessionStorage.setItem(
      "ultron_hud_session_v1",
      JSON.stringify({ token: "jwt-s6", expiresAtMs: Date.now() + 3600_000, username: "daniel" })
    );

    class FakeMediaRecorder {
      mimeType = "audio/webm";
      ondataavailable: ((ev: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.ondataavailable?.({ data: new Blob(["abc"], { type: "audio/webm" }) });
      }
      stop() {
        this.onstop?.();
      }
    }
    vi.stubGlobal("MediaRecorder", FakeMediaRecorder);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
    });

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ username: "daniel", role: "ADMIN" });
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-windows", state: "IDLE", online: true, lastSeen: "2026-12-10T22:00:00Z" }],
          serverTimeCuiaba: "2026-12-10T22:00:00-04:00",
          providers: [],
          ledger24h: {
            since: "2026-12-09T22:00:00Z",
            until: "2026-12-10T22:00:00Z",
            totalCalls: 4,
            totalTokensIn: 1200,
            totalTokensOut: 400,
            total429: 0,
            byProvider: [],
          },
        });
      }
      if (url.endsWith("/api/inbox")) return jsonResponse([]);
      if (url.endsWith("/api/radar")) {
        return jsonResponse({
          generatedAt: "2026-12-10T22:00:00Z",
          criticalCount: 1,
          highCount: 1,
          warningCount: 0,
          pcOnline: true,
          pcState: "IDLE",
          alerts: [
            {
              id: "inbox-overdue-9",
              category: "INBOX",
              severity: "CRITICAL",
              title: "Prazo vencido: FATURA",
              summary: "Boleto atrasado",
              targetRoute: "/inbox",
              resourceId: 9,
              dueAt: "2026-12-10T10:00:00Z",
            },
          ],
        });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/audio/transcribe") && init?.method === "POST") {
        return jsonResponse({
          provider: "groq:whisper-large-v3-turbo",
          model: "whisper-large-v3-turbo",
          text: "Criar lembrete de revisar fatura amanha",
          latencyMs: 140,
          burnRateAlert: false,
          warning: null,
        });
      }
      if (url.endsWith("/api/ask") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        expect(body.useRag).toBe(true);
        expect(body.sensitive).toBe(true);
        return jsonResponse({
          conversationId: 88,
          persona: "JARVIS",
          provider: "groq:qwen/qwen3.8-27b",
          reply: "Fatura registrada na sua Inbox, Daniel.",
          tokensIn: 80,
          tokensOut: 25,
          latencyMs: 180,
          burnRateAlert: false,
          warning: null,
          actionsExecuted: [
            {
              tool: "create_inbox_item",
              status: "OK",
              detail: "Item adicionado a inbox (#10 [FATURA])",
              data: { inboxId: 10 },
            },
          ],
        });
      }
      if (url.endsWith("/api/conversations/88/compress") && init?.method === "POST") {
        return jsonResponse({
          conversationId: 88,
          totalMessages: 2,
          compressedMessagesCount: 2,
          compressedUpToMessageId: 2,
          compressedSummary: "- Fatura registrada na inbox",
          containsSensitive: false,
          mode: "LOCAL_OLLAMA",
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/Radar de Urgencia/i)).toBeInTheDocument();
    expect(screen.getByText(/1 CRITICO/i)).toBeInTheDocument();
    expect(screen.getByText(/Prazo vencido: FATURA/i)).toBeInTheDocument();

    await user.click(await screen.findByLabelText(/Gravar audio Whisper STT/i));
    await user.click(screen.getByLabelText(/Gravar audio Whisper STT/i));
    expect(await screen.findByDisplayValue(/Criar lembrete de revisar fatura amanha/i)).toBeInTheDocument();

    // Ativar RAG Knowledge Base liga automaticamente Dado sensivel (ADR-011) e desabilita microfone Whisper
    await user.click(screen.getByLabelText(/Usar RAG na pergunta/i));
    expect(screen.getByLabelText(/Dado sensivel \(somente local\)/i)).toBeChecked();
    expect(screen.getByLabelText(/Gravar audio Whisper STT/i)).toBeDisabled();

    await user.click(screen.getByRole("button", { name: /^Enviar$/i }));

    expect(await screen.findByText(/Fatura registrada na sua Inbox, Daniel\./i)).toBeInTheDocument();
    expect(screen.getByText(/create_inbox_item:/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Comprimir Memoria/i }));
    expect(await screen.findByText(/Memoria comprimida \(2 msg -> LOCAL_OLLAMA\)/i)).toBeInTheDocument();

    // Desligar Dado sensivel reabilita microfone Whisper e desativa RAG automaticamente
    await user.click(screen.getByLabelText(/Dado sensivel \(somente local\)/i));
    expect(screen.getByLabelText(/Usar RAG na pergunta/i)).not.toBeChecked();
    expect(screen.getByLabelText(/Gravar audio Whisper STT/i)).not.toBeDisabled();
    expect(fetchMock).toHaveBeenCalled();
  });

  it("gerencia preferencias aprendidas, RAG pgvector no Perfil e triagem Gmail na Inbox", async () => {
    window.sessionStorage.setItem(
      "ultron_hud_session_v1",
      JSON.stringify({ token: "jwt-s6-2", expiresAtMs: Date.now() + 3600_000, username: "daniel" })
    );

    const prefs: Array<Record<string, unknown>> = [];
    let enqueuedCodeFactory: Record<string, unknown> | null = null;
    let gmailTriagePayload: Record<string, unknown> | null = null;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ username: "daniel", role: "ADMIN" });
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [],
          serverTimeCuiaba: "2026-12-10T22:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/inbox")) return jsonResponse([]);
      if (url.endsWith("/api/radar")) {
        return jsonResponse({
          generatedAt: "2026-12-10T22:00:00Z",
          criticalCount: 0,
          highCount: 0,
          warningCount: 0,
          pcOnline: true,
          pcState: "IDLE",
          alerts: [],
        });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/personas")) {
        return jsonResponse([
          {
            slug: "jarvis",
            personaCode: "JARVIS",
            displayName: "J.A.R.V.I.S.",
            subtitle: "Agente livre",
            accentTheme: "CYAN",
            systemPrompt: "Prompt",
            temperature: 0.3,
            maxOutputTokens: 1024,
            defaultComplexity: "NORMAL",
            sensitiveByDefault: false,
            tone: "Direto",
            verbosity: "CONCISE",
            sarcasmLevel: "SURGICAL",
            addressing: "Daniel",
            userContext: "Cuiaba",
            updatedAt: "2026-12-10T22:00:00Z",
          },
        ]);
      }
      if (url.endsWith("/api/preferences") && (!init?.method || init.method === "GET")) {
        return jsonResponse(prefs);
      }
      if (url.endsWith("/api/preferences") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        const item = {
          id: 50,
          prefKey: body.prefKey,
          category: body.category || "OPERACIONAL",
          prefValue: body.prefValue,
          source: "MANUAL",
          confidence: 0.9,
          reinforcementCount: 1,
          sensitive: false,
          active: true,
          lastUsedAt: "2026-12-10T22:00:00Z",
          createdAt: "2026-12-10T22:00:00Z",
          updatedAt: "2026-12-10T22:00:00Z",
        };
        prefs.push(item);
        return jsonResponse(item, 201);
      }
      if (url.endsWith("/api/worker/tasks") && (!init?.method || init.method === "GET")) {
        return jsonResponse(
          enqueuedCodeFactory
            ? [
                {
                  id: 301,
                  taskType: "CODE_FACTORY",
                  payload: enqueuedCodeFactory,
                  result: null,
                  status: "PENDING",
                  createdAt: "2026-12-11T12:00:00Z",
                  completedAt: null,
                },
              ]
            : []
        );
      }
      if (url.endsWith("/api/worker/tasks") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        enqueuedCodeFactory = body.payload;
        return jsonResponse(
          {
            id: 301,
            taskType: body.taskType,
            payload: body.payload,
            result: null,
            status: "PENDING",
            createdAt: "2026-12-11T12:00:00Z",
            completedAt: null,
          },
          201
        );
      }
      if (url.endsWith("/api/projects/reports")) return jsonResponse([]);
      if (url.endsWith("/api/integrations/telegram/status")) {
        return jsonResponse({
          enabled: false,
          configured: false,
          pollingEnabled: false,
          pollingActive: false,
          lastPollSuccessAt: null,
          lastError: null,
        });
      }
      if (url.endsWith("/api/rag/status")) {
        return jsonResponse({
          baseDir: "/app/knowledge-base",
          dirExists: true,
          postgresVectorEnabled: true,
          totalChunks: 3,
          distinctFiles: 1,
          pillars: ["01-ARQUITETURA"],
        });
      }
      if (url.includes("/api/rag/search")) {
        return jsonResponse({
          query: "arquitetura",
          vectorUsed: true,
          matches: [
            {
              id: 1,
              pillar: "01-ARQUITETURA",
              filePath: "01-arquitetura/regra.md",
              chunkIndex: 0,
              contentChunk: "Cofre local protege tokens.",
              similarity: 0.91,
            },
          ],
        });
      }
      if (url.endsWith("/api/briefings")) {
        return jsonResponse({ briefings: [], latest: null, serverTimeCuiaba: "2026-12-10T22:00:00-04:00" });
      }
      if (url.endsWith("/api/routines")) return jsonResponse([]);
      if (url.endsWith("/api/routines/today")) return jsonResponse({ dateCuiaba: "2026-12-10", routines: [] });
      if (url.endsWith("/api/backups")) return jsonResponse([]);
      if (url.endsWith("/api/integrations/gmail/status")) {
        return jsonResponse({
          enabled: true,
          configured: true,
          query: "is:unread",
          lastSyncAt: null,
          lastError: null,
          lastTriagedCount: 0,
          totalTriaged: 0,
        });
      }
      if (url.endsWith("/api/integrations/gmail/triage") && init?.method === "POST") {
        gmailTriagePayload = JSON.parse(String(init.body));
        return jsonResponse({
          fetchedCount: 1,
          newlyTriagedCount: 1,
          createdInboxCount: 1,
          items: [
            {
              gmailMessageId: "m1",
              category: "FATURA",
              priority: "HIGH",
              relevant: true,
              inboxEventId: 91,
              summary: "Fatura energia",
            },
          ],
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /Perfil J\.A\.R\.V\.I\.S\./i }));
    await user.type(await screen.findByLabelText(/Chave da Preferencia/i), "foco_manha");
    await user.type(screen.getByLabelText(/Valor da Preferencia/i), "Priorizar revisao as 08h");
    await user.click(screen.getByRole("button", { name: /Salvar Preferencia/i }));
    expect(await screen.findByText(/Priorizar revisao as 08h/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Consulta na Base RAG/i), "arquitetura");
    await user.click(screen.getByRole("button", { name: /^Buscar$/i }));
    expect(await screen.findByText(/Cofre local protege tokens\./i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Briefings & Inbox/i }));
    await user.click(await screen.findByRole("button", { name: /Triar Gmail \(Local\)/i }));
    expect(await screen.findByText(/Gmail triado no Ollama local: 1 novo\(s\), 1 item\(ns\) na Inbox\./i)).toBeInTheDocument();
    expect(gmailTriagePayload).toEqual({});

    await hudApi.runGmailTriage(7, "from:banco");
    expect(gmailTriagePayload).toEqual({ maxResults: 7, query: "from:banco" });

    // Valida que CODE_FACTORY na Cotas & PC envia project_dir, project_name e prompt corretos
    await user.click(screen.getByRole("button", { name: /Cotas & PC/i }));
    await user.selectOptions(await screen.findByLabelText(/Tipo de tarefa local/i), "CODE_FACTORY");
    await user.type(screen.getByLabelText(/Pasta autorizada/i), "C:\\Projetos\\HudApp");
    await user.type(screen.getByPlaceholderText(/Nome do projeto/i), "HudApp");
    await user.type(screen.getByPlaceholderText(/Escopo \/ prompt do projeto/i), "Gerar relatorio Mark II");
    await user.click(screen.getByRole("button", { name: /Enfileirar Tarefa Local/i }));
    expect(await screen.findByText(/Tarefa #301 \(CODE_FACTORY\) enfileirada\./i)).toBeInTheDocument();
    expect(enqueuedCodeFactory).toEqual({
      project_dir: "C:\\Projetos\\HudApp",
      project_name: "HudApp",
      prompt: "Gerar relatorio Mark II",
    });
  });

  it("exige confirmacao explicita no HUD para acoes pendentes de atalho e FILE_JANITOR", async () => {
    window.sessionStorage.setItem(
      "ultron_hud_session_v1",
      JSON.stringify({ token: "jwt-confirm-1", expiresAtMs: Date.now() + 3600_000, username: "daniel" })
    );

    let shortcutCalledPayload: Record<string, unknown> | null = null;
    let janitorEnqueuedPayload: Record<string, unknown> | null = null;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ username: "daniel", role: "ADMIN" });
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "ACTIVE", online: true, lastSeen: "2026-12-11T12:00:00Z" }],
          serverTimeCuiaba: "2026-12-11T10:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/inbox")) return jsonResponse([]);
      if (url.endsWith("/api/radar")) {
        return jsonResponse({
          generatedAt: "2026-12-11T12:00:00Z",
          criticalCount: 0,
          highCount: 0,
          warningCount: 0,
          pcOnline: true,
          pcState: "ACTIVE",
          alerts: [],
        });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/ask")) {
        return jsonResponse({
          conversationId: 88,
          persona: "JARVIS",
          provider: "google:gemini-3.5-flash-lite",
          reply: "Aguardando sua confirmacao, Daniel.",
          tokensIn: 25,
          tokensOut: 14,
          latencyMs: 90,
          burnRateAlert: false,
          warning: null,
          actionsExecuted: [
            {
              tool: "run_safe_shortcut",
              status: "CONFIRMATION_REQUIRED",
              detail: "Confirmacao explicita obrigatoria antes de acionar atalho no PC: LAUNCH_ALLOWED_APP -> notepad",
              data: {
                confirmType: "WORKER_SHORTCUT",
                action: "LAUNCH_ALLOWED_APP",
                target: "notepad",
              },
            },
            {
              tool: "enqueue_worker_task",
              status: "CONFIRMATION_REQUIRED",
              detail: "Confirmacao explicita obrigatoria para mover duplicados (dry_run=false).",
              data: {
                confirmType: "WORKER_TASK",
                taskType: "FILE_JANITOR",
                payload: { target_dir: "C:\\Docs", dry_run: false },
                dryRunLocked: true,
              },
            },
          ],
        });
      }
      if (url.endsWith("/api/worker/shortcuts/run") && init?.method === "POST") {
        shortcutCalledPayload = JSON.parse(String(init.body));
        return jsonResponse({
          ok: true,
          action: "LAUNCH_ALLOWED_APP",
          target: "notepad",
          detail: "Aplicativo notepad iniciado.",
          state: "ACTIVE",
        });
      }
      if (url.endsWith("/api/worker/tasks") && init?.method === "POST") {
        janitorEnqueuedPayload = JSON.parse(String(init.body));
        return jsonResponse(
          {
            id: 404,
            taskType: "FILE_JANITOR",
            payload: janitorEnqueuedPayload?.payload ?? {},
            result: null,
            status: "PENDING",
            createdAt: "2026-12-11T12:00:00Z",
            completedAt: null,
          },
          201
        );
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByPlaceholderText(/Enviar comando para JARVIS/i), "Abra notepad e limpe Docs");
    await user.click(screen.getByRole("button", { name: /Enviar/i }));

    expect(await screen.findByText(/Aguardando sua confirmacao, Daniel\./i)).toBeInTheDocument();
    expect(shortcutCalledPayload).toBeNull();
    expect(janitorEnqueuedPayload).toBeNull();

    await user.click(screen.getByRole("button", { name: /Confirmar e Executar/i }));
    expect(await screen.findByText(/Aplicativo notepad iniciado\./i)).toBeInTheDocument();
    expect(shortcutCalledPayload).toEqual({ action: "LAUNCH_ALLOWED_APP", target: "notepad" });

    await user.click(screen.getByRole("button", { name: /Simular \(dry_run\)/i }));
    expect(await screen.findByText(/Simulacao \(dry_run=true\) confirmada e enfileirada \(#404/i)).toBeInTheDocument();
    expect(janitorEnqueuedPayload).toEqual({
      taskType: "FILE_JANITOR",
      payload: { target_dir: "C:\\Docs", dry_run: true },
    });
  });

  it("reabre direto no chat com JWT persistido no localStorage e respeita sessionStorage quando desmarcado", async () => {
    window.localStorage.setItem(
      "ultron_hud_session_v1",
      JSON.stringify({ token: "jwt-remembered-1", username: "daniel", expiresAtMs: Date.now() + 3600_000 })
    );

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ username: "daniel", role: "ADMIN" });
      if (url.endsWith("/api/auth/login")) {
        return jsonResponse({
          token: "jwt-session-only",
          tokenType: "Bearer",
          expiresInSeconds: 3600,
          username: "daniel",
        });
      }
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [],
          serverTimeCuiaba: "2026-12-13T13:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/inbox")) return jsonResponse([]);
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/radar")) {
        return jsonResponse({
          generatedAt: "2026-12-13T13:00:00Z",
          criticalCount: 0,
          highCount: 0,
          warningCount: 0,
          pcOnline: true,
          pcState: "ACTIVE",
          alerts: [],
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    render(<App />);

    // Entra direto no chat sem passar pela tela de senha
    expect(await screen.findByText(/Canal Direto \/\/ JARVIS/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Entrar no HUD/i })).not.toBeInTheDocument();

    // Sair limpa localStorage e volta para tela de login
    await user.click(screen.getByRole("button", { name: /Sair/i }));
    expect(await screen.findByRole("button", { name: /Entrar no HUD/i })).toBeInTheDocument();
    expect(window.localStorage.getItem("ultron_hud_session_v1")).toBeNull();

    // Desmarcar Manter conectado grava apenas em sessionStorage
    await user.click(screen.getByLabelText(/Manter conectado neste PC/i));
    await user.type(screen.getByLabelText(/Operador/i), "daniel");
    await user.type(screen.getByLabelText(/Senha/i), "SenhaSegura#2026");
    await user.click(screen.getByRole("button", { name: /Entrar no HUD/i }));

    expect(await screen.findByText(/Canal Direto \/\/ JARVIS/i)).toBeInTheDocument();
    expect(window.sessionStorage.getItem("ultron_hud_session_v1")).toContain("jwt-session-only");
    expect(window.localStorage.getItem("ultron_hud_session_v1")).toBeNull();
  });

  it("exibe aba Obsidian com busca combinada, captura diaria, sync de memoria e confirmacao no chat", async () => {
    window.sessionStorage.setItem(
      "ultron_hud_session_v1",
      JSON.stringify({ token: "jwt-obs-1", expiresAtMs: Date.now() + 3600_000, username: "daniel" })
    );

    let savedDailyPayload: Record<string, unknown> | null = null;
    let savedNotePayload: Record<string, unknown> | null = null;

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ username: "daniel", role: "ADMIN" });
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "ACTIVE", online: true, lastSeen: "2026-12-21T09:00:00Z" }],
          serverTimeCuiaba: "2026-12-21T05:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/inbox")) return jsonResponse([]);
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/radar")) {
        return jsonResponse({
          generatedAt: "2026-12-21T09:00:00Z",
          criticalCount: 0,
          highCount: 0,
          warningCount: 0,
          pcOnline: true,
          pcState: "ACTIVE",
          alerts: [],
        });
      }
      if (url.endsWith("/api/ask") && init?.method === "POST") {
        return jsonResponse({
          conversationId: 91,
          persona: "JARVIS",
          provider: "ollama-qwen-7b",
          reply: "Preparei a nota para sua revisao.",
          tokensIn: 30,
          tokensOut: 15,
          latencyMs: 95,
          burnRateAlert: false,
          warning: null,
          actionsExecuted: [
            {
              tool: "write_obsidian_note",
              status: "CONFIRMATION_REQUIRED",
              detail: "Confirmacao explicita obrigatoria antes de gravar nota no Obsidian: 06-Projetos/Plano.md",
              data: {
                confirmType: "OBSIDIAN_NOTE",
                folder: "06-Projetos",
                filename: "Plano.md",
                title: "Plano",
                content: "Conectar [[00-Painel-Cerebro]] ao Obsidian.",
                tags: ["projeto"],
                wikilinks: ["00-Painel-Cerebro"],
                mode: "append",
                source: "jarvis-chat",
              },
            },
          ],
        });
      }
      if (url.endsWith("/api/obsidian/status")) {
        return jsonResponse({
          workerOnline: true,
          workerState: "ACTIVE",
          writeRoot: "C:/JARVIS-ULTRO-VISAO/04-knowledge-base",
          vaults: [
            {
              name: "04-knowledge-base",
              path: "C:/JARVIS-ULTRO-VISAO/04-knowledge-base",
              noteCount: 7,
              isWriteRoot: true,
            },
          ],
          rag: {
            baseDir: "/app/knowledge-base",
            dirExists: true,
            postgresVectorEnabled: true,
            totalChunks: 12,
            distinctFiles: 4,
            pillars: ["01-ARQUITETURA"],
          },
        });
      }
      if (url.includes("/api/obsidian/search")) {
        return jsonResponse({
          query: "arquitetura",
          workerOnline: true,
          workerError: null,
          totalScanned: 7,
          liveMatches: [
            {
              vault: "04-knowledge-base",
              title: "Painel Central",
              relativePath: "00-Painel-Cerebro.md",
              fullPath: "C:/JARVIS-ULTRO-VISAO/04-knowledge-base/00-Painel-Cerebro.md",
              tags: ["moc"],
              wikilinks: ["JARVIS-ULTRO-VISAO"],
              snippet: "Mapa central do cerebro conjunto.",
              modifiedAt: "2026-12-21T09:00:00Z",
              score: 90,
            },
          ],
          vectorUsed: true,
          semanticMatches: [],
        });
      }
      if (url.endsWith("/api/obsidian/sync-brain") && init?.method === "POST") {
        return jsonResponse({
          preferencesExported: 3,
          compressedMemoriesExported: 2,
          projectReportsExported: 1,
          writtenFiles: ["05-Jarvis-Memoria/Licoes-Aprendidas.md"],
        });
      }
      if (url.endsWith("/api/obsidian/daily/append") && init?.method === "POST") {
        savedDailyPayload = JSON.parse(String(init.body));
        return jsonResponse({
          ok: true,
          action: "DAILY_APPENDED",
          relativePath: "00-Entrada-e-Diario/2026-12-21.md",
          fullPath: "C:/JARVIS-ULTRO-VISAO/04-knowledge-base/00-Entrada-e-Diario/2026-12-21.md",
          bytesWritten: 220,
          created: false,
          state: "ACTIVE",
        });
      }
      if (url.endsWith("/api/obsidian/note") && init?.method === "POST") {
        savedNotePayload = JSON.parse(String(init.body));
        return jsonResponse({
          ok: true,
          action: "CREATED",
          relativePath: "06-Projetos/Plano.md",
          fullPath: "C:/JARVIS-ULTRO-VISAO/04-knowledge-base/06-Projetos/Plano.md",
          bytesWritten: 180,
          created: true,
          state: "ACTIVE",
        });
      }
      return jsonResponse({});
    });

    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByPlaceholderText(/Enviar comando para JARVIS/i), "Salve o plano no Obsidian");
    await user.click(screen.getByRole("button", { name: /^Enviar$/i }));
    expect(await screen.findByText(/Conectar \[\[00-Painel-Cerebro\]\] ao Obsidian\./i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Salvar no Obsidian/i }));
    expect(await screen.findByText(/Nota salva no Obsidian \(CREATED\): 06-Projetos\/Plano\.md/i)).toBeInTheDocument();
    expect(savedNotePayload).toMatchObject({ folder: "06-Projetos", filename: "Plano.md" });

    await user.click(screen.getByRole("button", { name: /Cerebro Obsidian/i }));
    expect(await screen.findByText(/Cerebro Conjunto \/\/ Obsidian/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Sincronizar Memoria/i }));
    expect(await screen.findByText(/3 preferencia\(s\), 2 memoria\(s\)/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Buscar no Obsidian/i), "arquitetura");
    await user.click(screen.getByRole("button", { name: /Pesquisar/i }));
    expect(await screen.findByText(/Mapa central do cerebro conjunto\./i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Conteudo Markdown/i), "Revisar grafo do Obsidian");
    await user.click(screen.getByRole("button", { name: /Adicionar ao Diario/i }));
    expect(await screen.findByText(/Nota diaria atualizada: 00-Entrada-e-Diario\/2026-12-21\.md/i)).toBeInTheDocument();
    expect(savedDailyPayload).toMatchObject({ content: "Revisar grafo do Obsidian" });
  });
});
