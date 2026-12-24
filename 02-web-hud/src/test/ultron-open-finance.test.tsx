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

function mockBackend() {
  const spy = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
    if (url.endsWith("/api/auth/me")) {
      return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
    }
    if (url.endsWith("/api/conversations")) return jsonResponse([]);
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
    if (url.endsWith("/api/worker/tasks")) return jsonResponse([]);
    if (url.endsWith("/api/quotas")) {
      return jsonResponse({
        localOnline: true,
        nodes: [{ nodeName: "pc-cuiaba", state: "WORK", online: true, lastSeen: "2026-12-24T10:00:00Z" }],
        serverTimeCuiaba: "2026-12-24T06:22:00-04:00",
        providers: [
          {
            providerName: "google:gemini-3.1-flash-lite",
            tier: "FREE_POOL",
            dailyTokenLimit: null,
            dailyTokenLimitInformed: false,
            tokensUsedToday: 24400,
            dailyRequestLimit: 500,
            requestsUsedToday: 5,
            rpmLimit: 15,
            tpmLimit: 250000,
            status: "ACTIVE",
            resetAt: "2026-12-25T00:00:00Z",
            utilizationRatio: 0.01,
            burnRateAlert: false,
          },
        ],
        ledger24h: {
          since: "2026-12-23T10:00:00Z",
          until: "2026-12-24T10:00:00Z",
          totalCalls: 5,
          totalTokensIn: 35237,
          totalTokensOut: 3399,
          total429: 0,
          byProvider: [
            {
              providerName: "google:gemini-3.1-flash-lite",
              calls: 5,
              tokensIn: 35237,
              tokensOut: 3399,
              rateLimited429: 0,
              avgLatencyMs: 620,
            },
          ],
        },
        ledger7d: {
          since: "2026-12-17T10:00:00Z",
          until: "2026-12-24T10:00:00Z",
          totalCalls: 19,
          totalTokensIn: 140000,
          totalTokensOut: 22000,
          total429: 0,
          byProvider: [],
        },
      });
    }
    return jsonResponse({}, 404);
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ULTRON Open Finance & FinOps Overlay Fullscreen", () => {
  it("abre em tela cheia, navega por abas (mouse e teclado), mascara valores e restaura foco ao fechar com ESC", async () => {
    const user = userEvent.setup();
    mockBackend();

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i }));
    const openBtn = screen.getByRole("button", { name: /FinOps & Cotas/i });
    await user.click(openBtn);

    const dialog = await screen.findByRole("dialog", { name: /U\.L\.T\.R\.O\.N\. Open Finance e FinOps/i });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText(/Dados fictícios/i)).toBeInTheDocument();
    expect(screen.getByText(/R\$ 48\.720,40/)).toBeInTheDocument();

    // WAI-ARIA keyboard tab switching
    const overviewTab = screen.getByRole("tab", { name: /^Visão geral$/i });
    overviewTab.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: /^Contas$/i })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAttribute("id", "of-panel-accounts");

    // Per-bank revocation flow (revogar tão claro quanto conectar)
    const revokeBtns = await screen.findAllByRole("button", { name: /Revogar acesso/i });
    await user.click(revokeBtns[0]);
    await user.click(screen.getByRole("button", { name: /Confirmar revogação/i }));
    expect(await screen.findByRole("button", { name: /^Reconectar$/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Reconectar$/i }));

    // Privacy toggle hides values
    await user.click(screen.getByRole("button", { name: /Ocultar valores/i }));
    expect(screen.getAllByText(/R\$ •••••/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /Mostrar valores/i }));

    // Switch to Extrato tab and filter
    await user.click(screen.getByRole("tab", { name: /^Extrato$/i }));
    expect(await screen.findByText(/Detalhes do Lançamento/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Receitas$/i }));
    expect(screen.getAllByText(/Salário \/ Projeto Demo/i).length).toBeGreaterThan(0);

    // Switch to Assinaturas and simulate cancellation
    await user.click(screen.getByRole("tab", { name: /Assinaturas/i }));
    const cutButtons = await screen.findAllByRole("button", { name: /Simular corte/i });
    await user.click(cutButtons[0]);
    expect(await screen.findByText(/Corte simulado/i)).toBeInTheDocument();

    // Switch to FinOps IA (real data, humanized headings)
    await user.click(screen.getByRole("tab", { name: /FinOps IA/i }));
    expect((await screen.findAllByText(/Dados reais/i)).length).toBeGreaterThan(0);
    expect(screen.getByText(/Consumo por provedor/i)).toBeInTheDocument();
    expect(screen.getByText(/Provedores de IA disponíveis/i)).toBeInTheDocument();
    expect(screen.getByText(/620 ms/i)).toBeInTheDocument();

    // Close via ESC (170ms exit) and verify focus restoration
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /U\.L\.T\.R\.O\.N\. Open Finance e FinOps/i })).not.toBeInTheDocument();
    });
    expect(openBtn).toHaveFocus();
  });

  it("simula estados parcial, expirado, revogado, vazio e erro no rodapé", async () => {
    const user = userEvent.setup();
    mockBackend();

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i }));
    await user.click(screen.getByRole("button", { name: /FinOps & Cotas/i }));
    await screen.findByRole("dialog", { name: /U\.L\.T\.R\.O\.N\. Open Finance e FinOps/i });

    const stateSelect = screen.getByLabelText(/Simular estado Open Finance/i);

    await user.selectOptions(stateSelect, "partial");
    expect(await screen.findByText(/Atualização parcial/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Atualizar só Itaú/i }));
    expect(screen.queryByText(/Atualização parcial/i)).not.toBeInTheDocument();

    await user.selectOptions(stateSelect, "expired");
    expect(await screen.findByText(/Acesso expirado/i)).toBeInTheDocument();

    await user.selectOptions(stateSelect, "revoked");
    expect(await screen.findByText(/Acesso revogado/i)).toBeInTheDocument();

    await user.selectOptions(stateSelect, "empty");
    expect(await screen.findByText(/Nenhuma conta conectada/i)).toBeInTheDocument();

    await user.selectOptions(stateSelect, "error");
    expect(await screen.findByText(/Não foi possível atualizar os dados/i)).toBeInTheDocument();
  });

  it("força modo Local (sensitive=true) ao enviar auditoria financeira para o chat (ADR-011)", async () => {
    const user = userEvent.setup();
    mockBackend();

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i }));
    await user.click(screen.getByRole("button", { name: /FinOps & Cotas/i }));
    await screen.findByRole("dialog", { name: /U\.L\.T\.R\.O\.N\. Open Finance e FinOps/i });

    await user.click(screen.getByRole("button", { name: /Gerar Opção B no Chat/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: /U\.L\.T\.R\.O\.N\. Open Finance e FinOps/i })).not.toBeInTheDocument();
    });
    const textarea = screen.getByPlaceholderText(/Digite sua solicitação/i) as HTMLTextAreaElement;
    expect(textarea.value).toMatch(/OPÇÃO B enxuta/i);
    expect(screen.getByRole("button", { name: /^Local$/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText(/Modo Local \(Ollama\) ativado automaticamente/i)).toBeInTheDocument();
  });
});
