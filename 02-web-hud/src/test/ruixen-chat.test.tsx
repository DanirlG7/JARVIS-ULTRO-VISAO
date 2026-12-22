import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

type MockFetchHandler = (url: string, init?: RequestInit) => Response | Promise<Response>;

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
}

function installFetchMock(handler: MockFetchHandler) {
  const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return handler(url, init);
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Ruixen Moon Chat HUD sem login (ADR-024 / ADR-025)", () => {
  it("abre direto o chat sem pedir usuario ou senha e exibe estado gracioso de nucleo offline", async () => {
    const user = userEvent.setup();
    let online = false;

    installFetchMock((url) => {
      if (!online) {
        return Promise.reject(new Error("ECONNREFUSED"));
      }
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "ACTIVE", online: true, lastSeen: "2026-12-21T21:00:00Z" }],
          serverTimeCuiaba: "2026-12-21T21:00:00-04:00",
          providers: [],
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);

    expect(screen.queryByLabelText(/Usuário/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Senha/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Entrar no chat/i })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /^J\.A\.R\.V\.I\.S\.$/i })).toBeInTheDocument();
    expect(screen.queryByText(/Assistente operacional/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Núcleo inacessível/i)).toBeInTheDocument();
    });

    online = true;
    await user.click(screen.getByRole("button", { name: /Reconectar/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Núcleo inacessível/i)).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /Analisar Código/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Notas Obsidian/i })).toBeInTheDocument();
  });

  it("informa quando container antigo ainda retorna 401 no backend", async () => {
    installFetchMock((url) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) return jsonResponse({ error: "Unauthorized" }, 401);
      return jsonResponse({}, 404);
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText(/Núcleo exigiu autenticação \(401\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/modo-jogo\.ps1 -Mode Trabalho/i)).toBeInTheDocument();
  });

  it("aplica atalhos rapidos com troca de persona, particulas e ativacao de Local + RAG", async () => {
    const user = userEvent.setup();

    installFetchMock((url) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "IDLE", online: true, lastSeen: "2026-12-21T21:00:00Z" }],
          serverTimeCuiaba: "2026-12-21T21:00:00-04:00",
          providers: [],
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    const canvas = await screen.findByTestId("persona-particles");
    expect(canvas).toHaveAttribute("data-persona-color", "JARVIS");
    expect(document.querySelector('[data-testid="particle-title-canvas"]')).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Auditar FinOps/i }));
    expect(screen.getByRole("heading", { name: /^U\.L\.T\.R\.O\.N\.$/i })).toBeInTheDocument();
    expect(canvas).toHaveAttribute("data-persona-color", "ULTRON");

    await user.click(screen.getByRole("button", { name: /V\.I\.S\.Ã\.O\./i }));
    expect(canvas).toHaveAttribute("data-persona-color", "VISAO");

    await user.click(screen.getByRole("button", { name: /Notas Obsidian/i }));
    expect(screen.getByRole("button", { name: /^Local$/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^RAG$/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("envia pergunta para /api/ask sem JWT e permite confirmar acao WORKER_TASK em dry_run", async () => {
    const user = userEvent.setup();

    const fetchSpy = installFetchMock((url) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "IDLE", online: true, lastSeen: "2026-12-21T21:00:00Z" }],
          serverTimeCuiaba: "2026-12-21T21:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/ask")) {
        return jsonResponse({
          conversationId: 42,
          persona: "JARVIS",
          provider: "google:gemini-3.5-flash-lite",
          reply: "Contingência verificada, Senhor. Deseja simular a limpeza de duplicatas?",
          tokensIn: 120,
          tokensOut: 35,
          latencyMs: 410,
          burnRateAlert: false,
          warning: null,
          actionsExecuted: [
            {
              tool: "enqueue_worker_task",
              status: "CONFIRMATION_REQUIRED",
              detail: "Aguardando confirmação humana para FILE_JANITOR",
              data: {
                confirmType: "WORKER_TASK",
                taskType: "FILE_JANITOR",
                payload: { target: "C:\\Temp" },
              },
            },
          ],
        });
      }
      if (url.endsWith("/api/worker/tasks")) {
        return jsonResponse({
          id: 99,
          taskType: "FILE_JANITOR",
          payload: { target: "C:\\Temp", dry_run: true },
          result: null,
          status: "PENDING",
          createdAt: "2026-12-21T21:05:00Z",
          completedAt: null,
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    const textarea = await screen.findByPlaceholderText(/Digite sua solicitação/i);
    await user.type(textarea, "Verifique arquivos duplicados");
    await user.click(screen.getByRole("button", { name: /Enviar mensagem/i }));

    await screen.findByText(/Contingência verificada/i);
    expect(screen.getByText(/google:gemini-3\.5-flash-lite/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Simular \(dry_run\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/Simulação \(dry_run=true\) enfileirada \(#99/i)).toBeInTheDocument();
    });

    const taskCall = fetchSpy.mock.calls.find(([u]) => String(u).endsWith("/api/worker/tasks"));
    expect(taskCall).toBeDefined();
    const sentPayload = JSON.parse(String(taskCall![1]?.body));
    expect(sentPayload.payload.dry_run).toBe(true);
  });

  it("abre barra lateral com conversas e painel de status do PC sem botao Sair", async () => {
    const user = userEvent.setup();

    installFetchMock((url) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) {
        return jsonResponse([
          {
            id: 7,
            title: "Auditoria de faturas",
            persona: "JARVIS",
            containsSensitive: true,
            createdAt: "2026-12-21T20:00:00Z",
          },
        ]);
      }
      if (url.endsWith("/api/conversations/7/messages")) {
        return jsonResponse([
          {
            id: 1,
            role: "user",
            persona: "JARVIS",
            content: "Conferir fatura do mês",
            tokensIn: null,
            tokensOut: null,
            createdAt: "2026-12-21T20:00:00Z",
          },
          {
            id: 2,
            role: "assistant",
            persona: "JARVIS",
            content: "Fatura conferida localmente.",
            tokensIn: 50,
            tokensOut: 20,
            createdAt: "2026-12-21T20:00:02Z",
          },
        ]);
      }
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "WORK", online: true, lastSeen: "2026-12-21T21:00:00Z" }],
          serverTimeCuiaba: "2026-12-21T21:00:00-04:00",
          providers: [
            {
              providerName: "google:gemini-3.5-flash-lite",
              tier: "FREE_POOL",
              dailyTokenLimit: null,
              dailyTokenLimitInformed: false,
              tokensUsedToday: 1200,
              dailyRequestLimit: 500,
              requestsUsedToday: 410,
              rpmLimit: 15,
              tpmLimit: 250000,
              status: "ACTIVE",
              resetAt: "2026-12-22T00:00:00Z",
              utilizationRatio: 0.82,
              burnRateAlert: true,
            },
          ],
          ledger24h: {
            since: "2026-12-20T21:00:00Z",
            until: "2026-12-21T21:00:00Z",
            totalCalls: 12,
            totalTokensIn: 3000,
            totalTokensOut: 900,
            total429: 0,
            byProvider: [],
          },
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await screen.findByRole("heading", { name: /^J\.A\.R\.V\.I\.S\.$/i });

    await user.click(screen.getByRole("button", { name: /Alternar barra lateral/i }));

    expect(await screen.findByText(/Auditoria de faturas/i)).toBeInTheDocument();
    expect(screen.getByText(/410\/500/)).toBeInTheDocument();
    expect(screen.getByText(/Alerta de consumo/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sair/i })).not.toBeInTheDocument();

    await user.click(screen.getByText(/Auditoria de faturas/i));
    await screen.findByText(/Fatura conferida localmente\./i);
    expect(screen.getByRole("button", { name: /^Local$/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("exibe erro fail-closed 503 sem apagar o texto quando Local esta ativo e worker falha", async () => {
    const user = userEvent.setup();

    installFetchMock((url) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: false,
          nodes: [],
          serverTimeCuiaba: "2026-12-21T21:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/ask")) {
        return jsonResponse({ error: "Local Worker Unavailable" }, 503);
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await screen.findByRole("heading", { name: /^J\.A\.R\.V\.I\.S\.$/i });

    await user.click(screen.getByRole("button", { name: /^Local$/i }));
    const textarea = screen.getByPlaceholderText(/Digite sua solicitação/i);
    await user.type(textarea, "Dados privados da fatura");
    await user.click(screen.getByRole("button", { name: /Enviar mensagem/i }));

    await screen.findByRole("alert");
    expect(screen.getByRole("alert")).toHaveTextContent(/Bloqueio fail-closed \(503\)/i);
    expect(screen.getByPlaceholderText(/Digite sua solicitação/i)).toHaveValue("Dados privados da fatura");
  });
});
