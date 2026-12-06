import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { clearStoredSession } from "../api/client";

afterEach(() => {
  cleanup();
  clearStoredSession();
  window.sessionStorage?.clear();
});
