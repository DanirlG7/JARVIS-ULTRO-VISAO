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
    expect(window.sessionStorage.getItem("ultron_hud_session_v1")).toContain("jwt-token-test-123");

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
});
