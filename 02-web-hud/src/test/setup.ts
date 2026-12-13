import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { clearStoredSession } from "../api/client";

function ensureWebStorage(name: "localStorage" | "sessionStorage"): void {
  if (typeof window === "undefined") return;
  try {
    const existing = window[name];
    if (existing && typeof existing.getItem === "function" && typeof existing.clear === "function") {
      return;
    }
  } catch {
    // Node >= 25 experimental localStorage without --localstorage-file
  }

  const store = new Map<string, string>();
  const polyfill: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(String(key), String(value));
    },
  };

  Object.defineProperty(window, name, {
    value: polyfill,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, name, {
    value: polyfill,
    configurable: true,
    writable: true,
  });
}

ensureWebStorage("localStorage");
ensureWebStorage("sessionStorage");

afterEach(() => {
  cleanup();
  clearStoredSession();
  window.sessionStorage?.clear();
  window.localStorage?.clear();
});
