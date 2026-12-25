import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { resetOrganizerTokenCache } from "@/api/organizer";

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
  resetOrganizerTokenCache();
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
    expect(screen.getByRole("heading", { name: /^J\.A\.R\.V\.I\.S$/i })).toBeInTheDocument();
    expect(screen.queryByText(/Assistente operacional/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/Núcleo inacessível/i)).toBeInTheDocument();
    });
    expect(screen.getByTestId("pc-status-badge")).toHaveAttribute("data-node-mode", "offline");

    online = true;
    await user.click(screen.getByRole("button", { name: /Reconectar/i }));

    await waitFor(() => {
      expect(screen.queryByText(/Núcleo inacessível/i)).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByTestId("pc-status-badge")).toHaveAttribute("data-node-mode", "online");
    });
    await user.click(screen.getByTestId("pc-status-badge"));
    expect(await screen.findByRole("dialog", { name: /Detalhes de conexão do PC/i })).toBeInTheDocument();
    expect(screen.getByText(/pc-cuiaba/i)).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: /Monitor do PC/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Organizador de Arquivos/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Radar de Urgências/i })).toBeInTheDocument();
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

  it("atualiza particulas e chips de modulos ao trocar de persona e ativa Local + RAG", async () => {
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
    expect(document.querySelectorAll('header [data-orb-persona]').length).toBe(0);
    expect(document.querySelectorAll('form [data-orb-persona]').length).toBe(3);
    const switcher = screen.getByTestId("persona-switcher");
    expect(switcher).toHaveTextContent("J.A.R.V.I.SU.L.T.R.O.NV.I.S.Ã.O");
    expect(screen.getByRole("button", { name: /^J\.A\.R\.V\.I\.S$/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Monitor do PC/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i }));
    expect(screen.getByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("heading", { name: /^U\.L\.T\.R\.O\.N$/i })).toBeInTheDocument();
    expect(canvas).toHaveAttribute("data-persona-color", "ULTRON");
    expect(screen.getByRole("button", { name: /FinOps & Cotas/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Arena de Debate/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^V\.I\.S\.Ã\.O$/i }));
    expect(screen.getByRole("button", { name: /^V\.I\.S\.Ã\.O$/i })).toHaveAttribute("aria-pressed", "true");
    expect(canvas).toHaveAttribute("data-persona-color", "VISAO");
    expect(screen.getByRole("button", { name: /Vaults Obsidian/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Busca RAG/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^RAG$/i }));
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

    const askCall = fetchSpy.mock.calls.find(([u]) => String(u).endsWith("/api/ask"));
    expect(askCall).toBeDefined();
    const askPayload = JSON.parse(String(askCall![1]?.body));
    expect(askPayload.allowPersonaHandoff).toBe(false);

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
    await screen.findByRole("heading", { name: /^J\.A\.R\.V\.I\.S$/i });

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
    await screen.findByRole("heading", { name: /^J\.A\.R\.V\.I\.S$/i });

    await user.click(screen.getByRole("button", { name: /^Local$/i }));
    const fileInput = screen.getByLabelText(/Anexar arquivo de texto/i);
    const noteFile = new File(["valor=123"], "fatura.txt", { type: "text/plain" });
    await user.upload(fileInput, noteFile);
    expect(await screen.findByText("fatura.txt")).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(/Digite sua solicitação/i);
    await user.type(textarea, "/cod");
    await screen.findByRole("listbox", { name: /Comandos rápidos/i });
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: /Remover comando codigo/i })).toBeInTheDocument();

    await user.type(textarea, "Dados privados da fatura");
    await user.click(screen.getByRole("button", { name: /Enviar mensagem/i }));

    await screen.findByRole("alert");
    expect(screen.getByRole("alert")).toHaveTextContent(/Bloqueio fail-closed \(503\)/i);
    expect(screen.getByPlaceholderText(/Digite sua solicitação/i)).toHaveValue("Dados privados da fatura");
    expect(screen.getByRole("button", { name: /Remover comando codigo/i })).toBeInTheDocument();
    expect(screen.getByText("fatura.txt")).toBeInTheDocument();
  });

  it("abre Monitor do PC inline sem enviar mensagem ao chat e trata monitor offline", async () => {
    const user = userEvent.setup();
    let monitorOnline = true;

    const fetchSpy = installFetchMock((url) => {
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
      if (url.startsWith("/monitor")) {
        if (!monitorOnline) {
          return Promise.reject(new Error("ECONNREFUSED"));
        }
        if (url === "/monitor/") {
          return new Response('<html><head><meta name="monitor-token" content="tok-123"></head></html>', {
            status: 200,
            headers: { "Content-Type": "text/html" },
          });
        }
        if (url.startsWith("/monitor/api/status")) {
          return jsonResponse({
            timestamp: "2026-12-22T00:00:00Z",
            uptime_seconds: 3600,
            cpu: {
              name: "AMD Ryzen 5 5600X",
              logical_cores: 12,
              utilization_pct: 22.5,
              current_mhz: 4100,
              max_mhz: 4650,
              temp_c: 54,
              temp_source: "LHM",
              power_watts: 42.1,
            },
            gpu: {
              available: true,
              source: "LHM",
              name: "Radeon RX 6600",
              memory_type: "GDDR6",
              vram_total_mb: 8192,
              vram_used_mb: 2048,
              vram_percent: 25,
              utilization_pct: 12,
              memory_activity_pct: 15,
              temp_edge_c: 49,
              temp_hotspot_c: 61,
              fan_rpm: 1100,
              fan_pct: 32,
              core_clock_mhz: 900,
              mem_clock_mhz: 1750,
              voltage_mv: 850,
              power_watts: 28,
            },
            memory: { total_gb: 32, used_gb: 14.2, available_gb: 17.8, percent: 44.4 },
            disks: [{ mount: "C:", total_gb: 1000, used_gb: 450, free_gb: 550, percent: 45 }],
            chassis_fans: [],
            power_plan: {
              guid: "p1",
              name: "Equilibrado",
              available_plans: [{ guid: "p1", name: "Equilibrado" }],
            },
            lhm_connected: true,
            notes: [],
          });
        }
        if (url.startsWith("/monitor/api/processes")) {
          return jsonResponse({
            total_ram_gb: 32,
            used_ram_gb: 14.2,
            vram_total_mb: 8192,
            vram_used_mb: 2048,
            filtered_ram_mb: 420,
            filtered_vram_mb: 120,
            optional_count: 1,
            optional_ram_mb: 420,
            items: [
              {
                key: "discord",
                name: "Discord",
                pids: [1200],
                process_count: 2,
                ram_mb: 420,
                vram_mb: 120,
                vram_shared_mb: 0,
                cpu_pct: 1.5,
                category: "optional",
                category_reason: "Chat app",
                can_close: true,
              },
            ],
          });
        }
        if (url.startsWith("/monitor/api/events")) return jsonResponse([]);
        if (url.startsWith("/monitor/api/jarvis/briefing")) {
          return jsonResponse({
            slot: "sob_demanda",
            generated_at: "2026-12-22T00:00:00Z",
            health_status: "saudavel",
            headline: "Estação térmica estável",
            speech_summary: "Temperaturas sob controle.",
            recommendations: [],
          });
        }
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await screen.findByRole("button", { name: /Monitor do PC/i });

    await user.click(screen.getByRole("button", { name: /Monitor do PC/i }));

    expect(await screen.findByText(/Estação térmica estável/i)).toBeInTheDocument();
    expect(screen.getByText(/Curva Holográfica Ao Vivo/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Filtro RAM & VRAM/i }));
    expect(await screen.findByText(/Discord/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Sensores & Palco 3D/i }));
    expect(await screen.findByText(/Placa-Mãe B450M/i)).toBeInTheDocument();
    expect(fetchSpy.mock.calls.some(([u]) => String(u).endsWith("/api/ask"))).toBe(false);

    monitorOnline = false;
    await user.click(screen.getByRole("button", { name: /^Atualizar/i }));
    expect(await screen.findByText(/jarvis-pc-monitor não respondeu em 127\.0\.0\.1:8765/i)).toBeInTheDocument();
  });

  it("abre Organizador de Arquivos inline, dispara dry_run e fecha modulo ao trocar persona", async () => {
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
      if (url.endsWith("/api/obsidian/status")) {
        return jsonResponse({
          workerOnline: true,
          workerState: "IDLE",
          writeRoot: "C:\\Vault",
          vaults: [],
          rag: { baseDir: "", dirExists: false, postgresVectorEnabled: false, totalChunks: 0, distinctFiles: 0, pillars: [] },
        });
      }
      if (url === "/organizer/") {
        return new Response('<meta name="organizer-token" content="test-org-token" />', {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      }
      if (url.endsWith("/organizer/api/config")) {
        return jsonResponse({
          allowed_roots: ["C:\\Users\\daniel\\Desktop"],
          state: "ACTIVE",
          in_place_onedrive: true,
          cloud_mode: "in_place",
          include_empty: false,
        });
      }
      if (url.includes("/organizer/api/telemetry/disk-xray")) {
        return jsonResponse({
          drive: "C:\\",
          scanning: false,
          needs_scan: false,
          cached: true,
          scanned_at: "2026-12-22T01:00:00Z",
          mapped_bytes: 320 * 1024 * 1024 * 1024,
          disk_total_bytes: 475.9 * 1024 * 1024 * 1024,
          sections: [
            { section: "Programacao & Dev", size_bytes: 80 * 1024 ** 3, count: 12, top_items: ["JARVIS"] },
          ],
          items: [
            {
              name: "JARVIS-ULTRO-VISAO",
              path: "C:\\JARVIS-ULTRO-VISAO",
              section: "Programacao & Dev",
              size_bytes: 2 * 1024 ** 3,
              safety_policy: "protegido_codigo",
            },
          ],
        });
      }
      if (url.includes("/organizer/api/telemetry/disk")) {
        return jsonResponse({
          drive: "C:\\",
          total_gb: 475.9,
          used_gb: 361.93,
          free_gb: 113.97,
          used_pct: 76.1,
          free_pct: 23.9,
          ideal_ceiling_pct: 80,
          ideal_ceiling_gb: 380.72,
          headroom_gb: 18.79,
          zone: "IDEAL",
          alert_80: false,
          message: "Ate 80%: preserva >= 20% livres p/ Windows Update, pagefile e TRIM.",
        });
      }
      if (url.includes("/organizer/api/telemetry/apps")) {
        return jsonResponse({
          total_count: 82,
          categories: [{ category: "Dev", count: 12 }],
          apps: [{ name: "VS Code", publisher: "Microsoft", category: "Dev", estimated_size_mb: 512 }],
        });
      }
      if (url.includes("/organizer/api/organizer/history")) {
        return jsonResponse({ batches: [], count: 0 });
      }
      if (url.endsWith("/organizer/api/telemetry/environment")) {
        return jsonResponse({
          onedrive_running: true,
          cloud_mode: "in_place",
          in_place_onedrive: true,
          total_cloud_placeholders: 0,
          shortcut_targets_protected: 3,
        });
      }
      if (url.endsWith("/organizer/api/organizer/watcher/status")) {
        return jsonResponse({ running: false, paused_by_governor: null, cycles: 0, auto_moved_count: 0, logs: [] });
      }
      if (url.endsWith("/organizer/api/organizer/preview")) {
        return jsonResponse({
          roots_scanned: ["C:\\Users\\daniel\\Desktop"],
          destination_dirs: { local: "C:\\Users\\daniel\\Desktop\\Organizado" },
          in_place_onedrive: true,
          include_empty: false,
          truncated: false,
          state: "ACTIVE",
          planned_moves: [
            {
              source: "C:\\Users\\daniel\\Desktop\\Relatorio.pdf",
              destination: "C:\\Users\\daniel\\Desktop\\Organizado\\02_Documentos\\Relatorio.pdf",
              category: "02_Documentos",
              size_bytes: 2048,
              origin: "local",
              reason: "ext",
            },
          ],
          before_top_files: [
            {
              name: "Relatorio.pdf",
              source: "C:\\Users\\daniel\\Desktop\\Relatorio.pdf",
              category: "02_Documentos",
              origin: "local",
              size_bytes: 2048,
            },
          ],
          groups: [
            {
              group_name: "Grupo_Relatorio_Demo",
              category: "02_Documentos",
              count: 2,
              total_bytes: 6600,
              files: [
                {
                  name: "Relatorio.pdf",
                  source: "C:\\Users\\daniel\\Desktop\\Relatorio.pdf",
                  origin: "local",
                  size_bytes: 2048,
                },
              ],
            },
          ],
          exact_duplicates: [
            {
              sha256: "abc123",
              size_bytes: 3604,
              keeper: "C:\\Users\\daniel\\Desktop\\setup.exe",
              duplicates: ["C:\\Users\\daniel\\Desktop\\setup (1).exe"],
              reclaimable_bytes: 3604,
            },
          ],
          near_duplicate_groups: [],
          empty_files: [],
          protected_items: [],
          categories: [{ category: "02_Documentos", count: 5, total_bytes: 15237 }],
          summary: {
            organizable_count: 11,
            local_count: 11,
            cloud_count: 1,
            duplicate_count: 1,
            duplicate_bytes: 3604,
            near_duplicate_groups_count: 1,
            empty_count: 1,
            protected_count: 3,
            total_organizable_bytes: 39000,
          },
        });
      }
      if (url.endsWith("/api/debate")) {
        return jsonResponse({
          optionA: "Manter modular em React.",
          optionB: "Cuidado com bundle acima de 400 KB.",
          synthesis: "Seguir modularizacao com code splitting.",
          callsCount: 3,
          providersUsed: ["google"],
          totalTokensIn: 300,
          totalTokensOut: 150,
          burnRateAlert: false,
          warnings: [],
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Organizador de Arquivos/i }));

    expect((await screen.findAllByText("02_Documentos")).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/76\.1%/i).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: /^Simular$/i }));
    expect(await screen.findByText(/Simulacao concluida: 11 organizaveis, 1 duplicados SHA-256/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Antes × Depois$/i }));
    expect(await screen.findByText(/Antes × Depois — Como Vai Ficar/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Duplicados/i }));
    expect((await screen.findAllByText(/setup \(1\)\.exe/i)).length).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: /^Disco C:$/i }));
    expect((await screen.findAllByText(/JARVIS-ULTRO-VISAO/i)).length).toBeGreaterThan(0);

    expect(fetchSpy.mock.calls.some(([u]) => String(u).endsWith("/api/ask"))).toBe(false);

    await user.click(screen.getByRole("button", { name: /^U\.L\.T\.R\.O\.N$/i }));
    expect(screen.queryByRole("heading", { name: /Resumo Geral/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Arena de Debate/i }));
    await user.type(await screen.findByPlaceholderText(/Migrar backup/i), "Separar modulos em pastas");
    await user.click(screen.getByRole("button", { name: /Iniciar Debate/i }));
    expect(await screen.findByText(/Seguir modularizacao com code splitting\./i)).toBeInTheDocument();
    expect(screen.getAllByText(/Opção A/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Opção B/i).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: /Adotar Opção A/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Adotar Opção B/i })).toBeInTheDocument();
  });

  it("exibe aviso claro de offline quando o servico jarvis-organizador (8775) esta inacessivel", async () => {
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
      if (url.startsWith("/organizer")) {
        // Proxy Vite devolve HTTP 500 com corpo vazio quando a porta 8775 recusa conexao
        return new Response("", { status: 500, headers: { "Content-Type": "text/plain" } });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Organizador de Arquivos/i }));
    expect(await screen.findByText(/OFFLINE \(8775\)/i)).toBeInTheDocument();
    expect(screen.queryByText(/Erro HTTP 500/i)).not.toBeInTheDocument();
  });

  it("evita HTTP 422 ao clicar em Simular no Organizador sem ALLOWED_ROOTS configurado", async () => {
    const user = userEvent.setup();
    let previewCalled = false;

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
      if (url === "/organizer/") {
        return new Response('<meta name="organizer-token" content="tok" />', {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      }
      if (url.endsWith("/organizer/api/config")) {
        return jsonResponse({
          allowed_roots: [],
          state: "ACTIVE",
          in_place_onedrive: true,
          cloud_mode: "in_place",
          include_empty: false,
        });
      }
      if (url.endsWith("/organizer/api/organizer/preview")) {
        previewCalled = true;
        return jsonResponse({ detail: "paths vazio" }, 422);
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await user.click(await screen.findByRole("button", { name: /Organizador de Arquivos/i }));
    await user.click(await screen.findByRole("button", { name: /^Simular$/i }));

    expect(await screen.findByText(/Informe ao menos uma pasta permitida \(ALLOWED_ROOTS\)/i)).toBeInTheDocument();
    expect(previewCalled).toBe(false);
  });

  it("abre menu slash /codigo, exibe ContextMeterPill e Plano de Execucao unificado", async () => {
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
          nodes: [{ nodeName: "pc-cuiaba", state: "IDLE", online: true, lastSeen: "2026-12-22T21:00:00Z" }],
          serverTimeCuiaba: "2026-12-22T21:00:00-04:00",
          providers: [],
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    const textarea = await screen.findByPlaceholderText(/Digite sua solicitação/i);
    await user.type(textarea, "/cod");
    expect(await screen.findByRole("listbox", { name: /Comandos rápidos/i })).toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: /Remover comando codigo/i })).toBeInTheDocument();

    const ctxBtn = screen.getByRole("button", { name: /Contexto em/i });
    await user.click(ctxBtn);
    expect(await screen.findByText(/Janela de Contexto/i)).toBeInTheDocument();

    const complexityBtn = screen.getByRole("button", { name: /Nível de complexidade/i });
    expect(complexityBtn).toHaveTextContent("Normal");
    await user.click(complexityBtn);
    const listbox = await screen.findByRole("listbox", { name: /Níveis de complexidade/i });
    expect(listbox).toBeInTheDocument();
    expect(complexityBtn).toHaveAttribute("aria-activedescendant");
    await user.click(screen.getByRole("option", { name: /Critical \(Dossiê\)/i }));
    expect(complexityBtn).toHaveTextContent("Critical (Dossiê)");
    expect(screen.queryByRole("listbox", { name: /Níveis de complexidade/i })).not.toBeInTheDocument();

    const zenBtn = screen.getByRole("button", { name: /Ocultar chat para observar células/i });
    await user.click(zenBtn);
    expect(screen.getByRole("button", { name: /Mostrar chat/i })).toHaveAttribute("aria-pressed", "true");
  });

  it("busca, filtra por persona/sensivel, agrupa por data e recolhe PC & Cotas na barra lateral", async () => {
    const user = userEvent.setup();
    const todayIso = new Date().toISOString();
    const oldIso = "2026-11-01T12:00:00Z";

    installFetchMock((url) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) {
        return jsonResponse([
          {
            id: 10,
            title: "Revisão de cotas Groq",
            persona: "ULTRON",
            containsSensitive: false,
            createdAt: todayIso,
          },
          {
            id: 11,
            title: "Notas privadas financeiras",
            persona: "JARVIS",
            containsSensitive: true,
            compressedSummary: "Resumo compacto",
            createdAt: oldIso,
          },
        ]);
      }
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "WORK", online: true, lastSeen: todayIso }],
          serverTimeCuiaba: todayIso,
          providers: [
            { providerName: "p1", tier: "FREE_POOL", dailyTokenLimit: null, dailyTokenLimitInformed: false, tokensUsedToday: 0, dailyRequestLimit: 500, requestsUsedToday: 0, rpmLimit: 15, tpmLimit: 1000, status: "ACTIVE", resetAt: todayIso, utilizationRatio: 0, burnRateAlert: false },
            { providerName: "p2", tier: "FREE_POOL", dailyTokenLimit: null, dailyTokenLimitInformed: false, tokensUsedToday: 0, dailyRequestLimit: 500, requestsUsedToday: 0, rpmLimit: 15, tpmLimit: 1000, status: "ACTIVE", resetAt: todayIso, utilizationRatio: 0, burnRateAlert: false },
            { providerName: "p3", tier: "FREE_POOL", dailyTokenLimit: null, dailyTokenLimitInformed: false, tokensUsedToday: 0, dailyRequestLimit: 500, requestsUsedToday: 0, rpmLimit: 15, tpmLimit: 1000, status: "ACTIVE", resetAt: todayIso, utilizationRatio: 0, burnRateAlert: false },
            { providerName: "p4", tier: "FREE_POOL", dailyTokenLimit: null, dailyTokenLimitInformed: false, tokensUsedToday: 0, dailyRequestLimit: 500, requestsUsedToday: 0, rpmLimit: 15, tpmLimit: 1000, status: "ACTIVE", resetAt: todayIso, utilizationRatio: 0, burnRateAlert: false },
            { providerName: "p5-ativo", tier: "FREE_POOL", dailyTokenLimit: null, dailyTokenLimitInformed: false, tokensUsedToday: 1200, dailyRequestLimit: 500, requestsUsedToday: 42, rpmLimit: 15, tpmLimit: 1000, status: "ACTIVE", resetAt: todayIso, utilizationRatio: 0.08, burnRateAlert: false },
          ],
          ledger24h: {
            since: todayIso,
            until: todayIso,
            totalCalls: 25,
            totalTokensIn: 30000,
            totalTokensOut: 8755,
            total429: 0,
            byProvider: [],
          },
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await screen.findByRole("heading", { name: /^J\.A\.R\.V\.I\.S$/i });
    await user.click(screen.getByRole("button", { name: /Alternar barra lateral/i }));

    expect(await screen.findByText("Hoje")).toBeInTheDocument();
    expect(screen.getByText("Anteriores")).toBeInTheDocument();
    expect(screen.getByText("p5-ativo")).toBeInTheDocument();
    expect(screen.getByText(/Ver mais 1 provedor$/i)).toBeInTheDocument();
    expect(screen.getByText(/38,8k tok/i)).toBeInTheDocument();

    // Expande telemetria real do provedor ao clicar
    await user.click(screen.getByRole("button", { name: /p5-ativo/i }));
    expect(screen.getByText(/RPM: 15/i)).toBeInTheDocument();

    // Recolhe e reabre grupo de data Hoje
    const hojeToggle = screen.getByRole("button", { name: /^Hoje/i });
    await user.click(hojeToggle);
    expect(screen.queryByText(/Revisão de cotas Groq/i)).not.toBeInTheDocument();
    await user.click(hojeToggle);
    expect(screen.getByText(/Revisão de cotas Groq/i)).toBeInTheDocument();

    // Filtra por sensivel
    await user.click(screen.getByRole("button", { name: /Filtrar conversas locais sensíveis/i }));
    expect(screen.getByText(/Notas privadas financeiras/i)).toBeInTheDocument();
    expect(screen.queryByText(/Revisão de cotas Groq/i)).not.toBeInTheDocument();

    // Busca sem resultado e limpa filtros
    const searchInput = screen.getByRole("textbox", { name: /Buscar conversas/i });
    await user.type(searchInput, "inexistente");
    expect(screen.getByText(/Nenhuma conversa corresponde ao filtro/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Limpar filtros/i }));
    expect(screen.getByText(/Revisão de cotas Groq/i)).toBeInTheDocument();

    // Recolhe PC & Cotas
    const quotasToggle = screen.getByRole("button", { name: /PC & Cotas/i });
    expect(quotasToggle).toHaveAttribute("aria-expanded", "true");
    await user.click(quotasToggle);
    expect(quotasToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("p5-ativo")).not.toBeInTheDocument();
  });

  it("aborta /api/ask ao clicar em Parar resposta e deduplica fetch de token do monitor offline", async () => {
    const user = userEvent.setup();
    let askSignal: AbortSignal | undefined;
    let monitorRootCalls = 0;

    installFetchMock((url, init) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) return jsonResponse([]);
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "IDLE", online: true, lastSeen: "2026-12-22T21:00:00Z" }],
          serverTimeCuiaba: "2026-12-22T21:00:00-04:00",
          providers: [],
        });
      }
      if (url.endsWith("/api/ask")) {
        askSignal = init?.signal ?? undefined;
        return new Promise<Response>((_, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      }
      if (url === "/monitor/") {
        monitorRootCalls += 1;
        return new Response("", { status: 500, headers: { "Content-Type": "text/plain" } });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    const textarea = await screen.findByPlaceholderText(/Digite sua solicitação/i);
    await user.type(textarea, "Teste abort");
    await user.click(screen.getByRole("button", { name: /Enviar mensagem/i }));

    const stopBtn = await screen.findByRole("button", { name: /Parar resposta/i });
    expect(askSignal?.aborted).toBe(false);
    await user.click(stopBtn);

    expect(askSignal?.aborted).toBe(true);
    expect(screen.queryByText(/Núcleo inacessível/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Monitor do PC/i }));
    await screen.findByText(/PREVIEW · :8765 OFFLINE/i);
    expect(monitorRootCalls).toBe(1);
  });

  it("navegacao por teclado na busca da sidebar ignora grupos recolhidos", async () => {
    const user = userEvent.setup();
    const todayIso = new Date().toISOString();
    const oldIso = "2026-11-01T12:00:00Z";
    const requestedConvIds: string[] = [];

    installFetchMock((url) => {
      if (url.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (url.endsWith("/api/auth/me")) {
        return jsonResponse({ username: "daniel", role: "ADMIN", authEnabled: false });
      }
      if (url.endsWith("/api/conversations")) {
        return jsonResponse([
          { id: 10, title: "Conversa Hoje", persona: "JARVIS", containsSensitive: false, createdAt: todayIso },
          { id: 11, title: "Conversa Antiga", persona: "JARVIS", containsSensitive: false, createdAt: oldIso },
        ]);
      }
      if (url.endsWith("/api/conversations/10/messages")) {
        requestedConvIds.push("10");
        return jsonResponse([]);
      }
      if (url.endsWith("/api/conversations/11/messages")) {
        requestedConvIds.push("11");
        return jsonResponse([
          { id: 1, role: "user", persona: "JARVIS", content: "oi", tokensIn: null, tokensOut: null, createdAt: oldIso },
        ]);
      }
      if (url.endsWith("/api/quotas")) {
        return jsonResponse({
          localOnline: true,
          nodes: [{ nodeName: "pc-cuiaba", state: "IDLE", online: true, lastSeen: todayIso }],
          serverTimeCuiaba: todayIso,
          providers: [],
        });
      }
      return jsonResponse({}, 404);
    });

    render(<App />);
    await screen.findByRole("heading", { name: /^J\.A\.R\.V\.I\.S$/i });
    await user.click(screen.getByRole("button", { name: /Alternar barra lateral/i }));

    const hojeToggle = await screen.findByRole("button", { name: /^Hoje/i });
    await user.click(hojeToggle);
    expect(screen.queryByText("Conversa Hoje")).not.toBeInTheDocument();

    const searchInput = screen.getByRole("textbox", { name: /Buscar conversas/i });
    await user.click(searchInput);
    await user.keyboard("{ArrowDown}{Enter}");

    await screen.findByText("oi");
    expect(requestedConvIds).toEqual(["11"]);
  });
});
