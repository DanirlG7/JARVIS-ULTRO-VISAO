import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkHealth,
  clearAuthSession,
  createOverride,
  getStoredToken,
  normalizeBaseUrl,
  saveAuthSession,
  setStoredApiUrl,
} from "./client";

function createStorageMock() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe("HUD API client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, "localStorage", {
      value: createStorageMock(),
      configurable: true,
    });
    Object.defineProperty(globalThis, "sessionStorage", {
      value: createStorageMock(),
      configurable: true,
    });
  });

  it("normalizes LAN/HTTPS base URLs and rejects invalid protocols", () => {
    expect(normalizeBaseUrl(" http://192.168.1.50:8080/ ")).toBe("http://192.168.1.50:8080");
    expect(normalizeBaseUrl("")).toBe("");
    expect(() => normalizeBaseUrl("ftp://192.168.1.50")).toThrow();
  });

  it("reports core offline on network failures during healthcheck", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const ok = await checkHealth("http://192.168.1.50:8080");
    expect(ok).toBe(false);
  });

  it("sends JWT and persists user_overrides when clicking Ignorar", async () => {
    setStoredApiUrl("http://192.168.1.50:8080");
    saveAuthSession("jwt-test-token", "daniel", false);
    expect(getStoredToken()).toBe("jwt-test-token");

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 42,
          topic: "Ideia arriscada",
          jarvisAdvice: "Opcao A",
          ultronWarning: "Opcao B",
          userChoice: "IGNORED",
          failedLater: false,
          createdAt: "2026-12-06T12:30:00Z",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const saved = await createOverride({
      topic: "Ideia arriscada",
      jarvisAdvice: "Opcao A",
      ultronWarning: "Opcao B",
      userChoice: "IGNORED",
    });

    expect(saved.id).toBe(42);
    expect(saved.userChoice).toBe("IGNORED");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://192.168.1.50:8080/api/overrides",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer jwt-test-token",
        }),
      }),
    );
  });

  it("clears JWT session on 401 and flags 502 as core offline", async () => {
    saveAuthSession("jwt-old", "daniel", true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 401, error: "Unauthorized" }), { status: 401 })),
    );

    await expect(
      createOverride({ topic: "Teste", jarvisAdvice: null, ultronWarning: null, userChoice: "IGNORED" }),
    ).rejects.toMatchObject({
      status: 401,
      offline: false,
    });
    expect(getStoredToken()).toBeNull();

    saveAuthSession("jwt-new", "daniel", false);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 502, error: "Bad Gateway" }), { status: 502 })),
    );
    await expect(
      createOverride({ topic: "Teste", jarvisAdvice: null, ultronWarning: null, userChoice: "IGNORED" }),
    ).rejects.toMatchObject({
      status: 502,
      offline: true,
    });

    clearAuthSession();
  });
});
