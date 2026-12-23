import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import { loadEnv, type ProxyOptions } from "vite";
import { defineConfig } from "vitest/config";

function createLocalProxy(target: string, rewritePrefix?: RegExp): ProxyOptions {
  return {
    target,
    changeOrigin: true,
    rewrite: rewritePrefix ? (path) => path.replace(rewritePrefix, "") || "/" : undefined,
    configure: (proxy) => {
      proxy.on("proxyReq", (proxyReq) => {
        // ADR-016 / ADR-024: proxy local transparente sem acionar bloqueio de Origin
        proxyReq.removeHeader("origin");
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const proxyTarget = env.VITE_PROXY_TARGET || "http://127.0.0.1:8080";
  const monitorTarget = env.VITE_MONITOR_TARGET || "http://127.0.0.1:8765";
  const organizerTarget = env.VITE_ORGANIZER_TARGET || "http://127.0.0.1:8775";

  const apiProxyConfig: Record<string, string | ProxyOptions> = {
    "/api": createLocalProxy(proxyTarget),
    "/monitor": createLocalProxy(monitorTarget, /^\/monitor/),
    "/organizer": createLocalProxy(organizerTarget, /^\/organizer/),
  };

  return {
    plugins: [react()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      host: "127.0.0.1",
      port: 5173,
      strictPort: true,
      proxy: apiProxyConfig,
    },
    preview: {
      host: "127.0.0.1",
      port: 4173,
      strictPort: true,
      proxy: apiProxyConfig,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "react-vendor": ["react", "react-dom"],
            icons: ["lucide-react"],
          },
        },
      },
    },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: "./src/test/setup.ts",
      css: true,
    },
  };
});
