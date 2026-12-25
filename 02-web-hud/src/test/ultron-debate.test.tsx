import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "@/App";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function mockBackend(opts?: { debateStatus?: number }) {
  const createdOverrides: Array<Record<string, unknown>> = [];
  const spy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
    if (url.endsWith("/api/auth/me")) {
      return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
    }
    if (url.endsWith("/api/conversations")) return jsonResponse([]);
    if (url.endsWith("/api/quotas")) {
      return jsonResponse({ localOnline: true, nodes: [], serverTimeCuiaba: "2026-12-24T07:30:00-04:00", providers: [] });
    }
    if (url.endsWith("/api/overrides") && (!init?.method || init.method === "GET")) {
      return jsonResponse([
        {
          id: 1,
          topic: "Manter cache local sem TTL",
          jarvisAdvice: "Adicionar TTL de 15 min",
          ultronWarning: "Risco de memória stale",
          userChoice: "IGNORED - Deixar para depois",
          failedLater: true,
          createdAt: "2026-12-20T10:00:00Z",
        },
      ]);
    }
    if (url.endsWith("/api/overrides") && init?.method === "POST") {
      const payload = JSON.parse(String(init.body || "{}")) as Record<string, unknown>;
      createdOverrides.push(payload);
      return jsonResponse({
        id: 2,
        topic: String(payload.topic || ""),
        jarvisAdvice: payload.jarvisAdvice ?? null,
        ultronWarning: payload.ultronWarning ?? null,
        userChoice: String(payload.userChoice || ""),
        failedLater: false,
        createdAt: "2026-12-24T07:35:00Z",
      });
    }
    if (url.endsWith("/api/debate") && init?.method === "POST") {
      if (opts?.debateStatus === 503) {
        return jsonResponse({ message: "Worker offline" }, 503);
      }
      return jsonResponse({
        optionA: "- Subir **rclone crypt** com teste de restore antes.\n- Ativar Tailscale Serve depois.",
        optionB: "Usar `backup.ps1` simples com criptografia local e agendamento mínimo.",
        synthesis: "1. Caminho seguro: validar crypt antes.\n2. Caminho enxuto: automatizar restore primeiro.",
        callsCount: 3,
        providersUsed: ["google:gemini-3.1-flash-lite", "google:gemini-3.5-flash-lite"],
        totalTokensIn: 1200,
        totalTokensOut: 480,
        burnRateAlert: false,
        warnings: [],
      });
    }
    return jsonResponse({}, 404);
  });
  vi.stubGlobal("fetch", spy);
  return { spy, createdOverrides };
}

afterEach(() => {
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ULTRON Arena de Debate Fullscreen", () => {
  it("abre em tela cheia, executa debate com 3 colunas, registra override e restaura foco ao fechar com ESC", async () => {
    const user = userEvent.setup();
    const { createdOverrides } = mockBackend();

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i }));
    const openBtn = screen.getByRole("button", { name: /Arena de Debate/i });
    await user.click(openBtn);

    const dialog = await screen.findByRole("dialog", { name: /Arena de Debate Multi-Agente/i });
    expect(dialog).toBeInTheDocument();

    // Real overrides count loaded
    expect(await screen.findByRole("button", { name: /Overrides\s*1/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Overrides\s*1/i }));
    expect(screen.getByText(/Manter cache local sem TTL/i)).toBeInTheDocument();

    // Click starter chip and run debate
    await user.click(screen.getByRole("button", { name: /Backup & Tailscale/i }));
    await user.click(screen.getByRole("button", { name: /MEDIUM/i }));
    await user.click(screen.getByRole("button", { name: /Iniciar Debate/i }));

    expect(await screen.findByText(/Subir/i)).toBeInTheDocument();
    expect(screen.getByText(/1\.680/)).toBeInTheDocument();
    expect(screen.getAllByText(/rclone crypt/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Caminho enxuto/i)).toBeInTheDocument();

    // Focus single column then return to 3-column comparison
    await user.click(screen.getByRole("button", { name: /^B$/i }));
    expect(screen.queryByText(/Caminho enxuto/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /3 lados/i }));
    expect(screen.getByText(/Caminho enxuto/i)).toBeInTheDocument();

    // Ignore and record override
    await user.type(screen.getByPlaceholderText(/Justificativa opcional/i), "Vou manter backup local por enquanto");
    await user.click(screen.getByRole("button", { name: /Ignorar e registrar/i }));
    expect(await screen.findByText(/Decisão ignorada registrada em user_overrides/i)).toBeInTheDocument();
    expect(createdOverrides).toHaveLength(1);
    expect(createdOverrides[0].userChoice).toBe("Vou manter backup local por enquanto");

    // ESC closes overlay and restores focus
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /Arena de Debate Multi-Agente/i })).not.toBeInTheDocument();
    });
    expect(openBtn).toHaveFocus();
  });

  it("exibe bloqueio fail-closed 503 quando debate sensível falha no worker local", async () => {
    const user = userEvent.setup();
    mockBackend({ debateStatus: 503 });

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i }));
    await user.click(screen.getByRole("button", { name: /Arena de Debate/i }));
    await screen.findByRole("dialog", { name: /Arena de Debate Multi-Agente/i });

    await user.click(screen.getByRole("button", { name: /Somente local/i }));
    await user.click(screen.getByRole("button", { name: /Banco & Cache/i }));
    await user.click(screen.getByRole("button", { name: /Iniciar Debate/i }));

    expect(await screen.findByText(/Bloqueio fail-closed \(503\)/i)).toBeInTheDocument();
  });
});
