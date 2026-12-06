import React, { useCallback, useEffect, useState } from "react";
import { PersonaProvider, usePersona } from "./context/PersonaThemeContext";
import { PersonaSwitcher } from "./components/PersonaSwitcher";
import { OfflineBanner } from "./components/OfflineBanner";
import { LoginPage } from "./pages/LoginPage";
import { HomePage } from "./pages/HomePage";
import { ArenaDebatePage } from "./pages/ArenaDebatePage";
import { QuotasPage } from "./pages/QuotasPage";
import {
  checkHealth,
  clearAuthSession,
  getStoredApiUrl,
  getStoredToken,
  getStoredUsername,
} from "./api/client";

type TabId = "home" | "arena" | "quotas";

const HudShell: React.FC = () => {
  const { theme } = usePersona();
  const [authenticatedUser, setAuthenticatedUser] = useState<string | null>(() =>
    getStoredToken() ? getStoredUsername() ?? "daniel" : null,
  );
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [coreOffline, setCoreOffline] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const verifyConnection = useCallback(async () => {
    setCheckingHealth(true);
    const ok = await checkHealth();
    setCoreOffline(!ok);
    setCheckingHealth(false);
  }, []);

  useEffect(() => {
    if (authenticatedUser) {
      void verifyConnection();
    }
  }, [authenticatedUser, verifyConnection]);

  const handleLogout = useCallback(() => {
    clearAuthSession();
    setAuthenticatedUser(null);
  }, []);

  if (!authenticatedUser) {
    return <LoginPage onSuccess={(user) => setAuthenticatedUser(user)} />;
  }

  return (
    <div className="flex min-h-screen flex-col pb-16 sm:pb-0">
      <OfflineBanner
        offline={coreOffline}
        checking={checkingHealth}
        apiUrl={getStoredApiUrl()}
        onRetry={() => void verifyConnection()}
      />

      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className={`text-xs font-bold tracking-widest ${theme.accent}`}>
              {theme.label}
            </div>
            <div className="text-[11px] text-slate-400">
              Operador: {authenticatedUser} •{" "}
              <span className={coreOffline ? "text-amber-300" : "text-emerald-400"}>
                {coreOffline ? "Núcleo offline" : "Núcleo online"}
              </span>
            </div>
          </div>

          <PersonaSwitcher />

          <div className="flex items-center gap-2">
            <nav className="hidden gap-1 sm:flex" aria-label="Navegacao principal">
              <button
                type="button"
                onClick={() => setActiveTab("home")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activeTab === "home"
                    ? theme.badge + " border"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                Briefing &amp; Chat
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("arena")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activeTab === "arena"
                    ? theme.badge + " border"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                Arena Debate
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("quotas")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  activeTab === "quotas"
                    ? theme.badge + " border"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                Cotas &amp; PC
              </button>
            </nav>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs text-slate-400 hover:border-slate-600 hover:text-slate-200"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {activeTab === "home" && (
          <HomePage onNetworkStatus={setCoreOffline} onUnauthorized={handleLogout} />
        )}
        {activeTab === "arena" && (
          <ArenaDebatePage onNetworkStatus={setCoreOffline} onUnauthorized={handleLogout} />
        )}
        {activeTab === "quotas" && (
          <QuotasPage onNetworkStatus={setCoreOffline} onUnauthorized={handleLogout} />
        )}
      </main>

      {/* Navegacao inferior no celular (APK / PWA mobile) */}
      <nav
        aria-label="Navegacao mobile"
        className="fixed bottom-0 left-0 right-0 z-20 grid grid-cols-3 border-t border-slate-800 bg-slate-950/95 backdrop-blur sm:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveTab("home")}
          className={`py-3 text-xs font-semibold ${
            activeTab === "home" ? theme.accent : "text-slate-400"
          }`}
        >
          Briefing &amp; Chat
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("arena")}
          className={`py-3 text-xs font-semibold ${
            activeTab === "arena" ? theme.accent : "text-slate-400"
          }`}
        >
          Arena Debate
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("quotas")}
          className={`py-3 text-xs font-semibold ${
            activeTab === "quotas" ? theme.accent : "text-slate-400"
          }`}
        >
          Cotas &amp; PC
        </button>
      </nav>
    </div>
  );
};

export const App: React.FC = () => (
  <PersonaProvider>
    <HudShell />
  </PersonaProvider>
);

export default App;
