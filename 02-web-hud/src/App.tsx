import React, { useCallback, useEffect, useState } from "react";
import { hudApi, type QuotasResponse, type RadarSnapshot } from "./api/client";
import { HudLayout, type HudTab } from "./components/HudLayout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { PersonaProvider } from "./context/PersonaThemeContext";
import { ArenaDebatePage } from "./pages/ArenaDebatePage";
import { BriefingsInboxPage } from "./pages/BriefingsInboxPage";
import { HomeChatPage } from "./pages/HomeChatPage";
import { JarvisProfilePage } from "./pages/JarvisProfilePage";
import { LoginPage } from "./pages/LoginPage";
import { ObsidianPage } from "./pages/ObsidianPage";
import { QuotasPage } from "./pages/QuotasPage";

const AuthenticatedShell: React.FC = () => {
  const { handleApiError } = useAuth();
  const [activeTab, setActiveTab] = useState<HudTab>("chat");
  const [quotasData, setQuotasData] = useState<QuotasResponse | null>(null);
  const [radarData, setRadarData] = useState<RadarSnapshot | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const refreshTelemetry = useCallback(async () => {
    try {
      const [quotas, inbox, radar] = await Promise.all([
        hudApi.getQuotas(),
        hudApi.listInbox(),
        hudApi.getRadar().catch(() => null),
      ]);
      setQuotasData(quotas);
      setRadarData(radar);
      setPendingCount(inbox.filter((item) => !item.acknowledged).length);
    } catch (err) {
      handleApiError(err);
    }
  }, [handleApiError]);

  useEffect(() => {
    void refreshTelemetry();
    const timer = window.setInterval(() => {
      void refreshTelemetry();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [refreshTelemetry]);

  return (
    <HudLayout
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      localOnline={quotasData?.localOnline ?? null}
      nodes={quotasData?.nodes ?? []}
      serverTimeCuiaba={quotasData?.serverTimeCuiaba ?? null}
      pendingCount={pendingCount}
      radar={radarData}
    >
      {activeTab === "chat" && (
        <HomeChatPage
          localOnline={quotasData?.localOnline ?? null}
          onRefreshTelemetry={() => void refreshTelemetry()}
        />
      )}
      {activeTab === "debate" && (
        <ArenaDebatePage
          localOnline={quotasData?.localOnline ?? null}
          onRefreshTelemetry={() => void refreshTelemetry()}
        />
      )}
      {activeTab === "quotas" && (
        <QuotasPage quotasData={quotasData} onQuotasUpdated={setQuotasData} />
      )}
      {activeTab === "briefings" && (
        <BriefingsInboxPage onPendingCountChange={setPendingCount} />
      )}
      {activeTab === "obsidian" && <ObsidianPage />}
      {activeTab === "jarvis" && <JarvisProfilePage />}
    </HudLayout>
  );
};

const RootRouter: React.FC = () => {
  const { session, initializing } = useAuth();

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center font-mono text-xs text-[var(--muted-foreground)]">
        Inicializando telemetria do HUD...
      </div>
    );
  }

  if (!session) {
    return <LoginPage />;
  }

  return <AuthenticatedShell />;
};

export function App() {
  return (
    <PersonaProvider>
      <AuthProvider>
        <RootRouter />
      </AuthProvider>
    </PersonaProvider>
  );
}

export default App;
