import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  clearStoredSession,
  CoreOfflineError,
  getStoredSession,
  hudApi,
  type StoredSession,
  UnauthorizedError,
} from "@/api/client";

export type CoreStatus = "checking" | "online" | "offline";

type AuthContextValue = {
  session: StoredSession | null;
  coreStatus: CoreStatus;
  initializing: boolean;
  login: (username: string, password: string, rememberMe?: boolean) => Promise<void>;
  logout: () => void;
  refreshHealth: () => Promise<boolean>;
  handleApiError: (err: unknown) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<StoredSession | null>(() => getStoredSession());
  const [coreStatus, setCoreStatus] = useState<CoreStatus>("checking");
  const [initializing, setInitializing] = useState<boolean>(true);

  const logout = useCallback(() => {
    clearStoredSession();
    setSession(null);
  }, []);

  const refreshHealth = useCallback(async (): Promise<boolean> => {
    try {
      await hudApi.checkHealth();
      setCoreStatus("online");
      return true;
    } catch {
      setCoreStatus("offline");
      return false;
    }
  }, []);

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof CoreOfflineError) {
        setCoreStatus("offline");
      } else if (err instanceof UnauthorizedError) {
        logout();
      }
    },
    [logout]
  );

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function bootstrap() {
      const stored = getStoredSession();
      try {
        await hudApi.checkHealth(controller.signal);
        if (!active) return;
        setCoreStatus("online");

        if (stored) {
          try {
            await hudApi.me(controller.signal);
            if (!active) return;
            setSession(stored);
          } catch (err) {
            if (!active) return;
            if (err instanceof CoreOfflineError) {
              setCoreStatus("offline");
            } else {
              clearStoredSession();
              setSession(null);
            }
          }
        }
      } catch {
        if (!active) return;
        setCoreStatus("offline");
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    }

    void bootstrap();

    const interval = window.setInterval(() => {
      void refreshHealth();
    }, 30000);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [refreshHealth]);

  const login = useCallback(async (username: string, password: string, rememberMe = true) => {
    try {
      const nextSession = await hudApi.login(username, password, rememberMe);
      setCoreStatus("online");
      setSession(nextSession);
    } catch (err) {
      if (err instanceof CoreOfflineError) {
        setCoreStatus("offline");
      }
      throw err;
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        coreStatus,
        initializing,
        login,
        logout,
        refreshHealth,
        handleApiError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth deve ser usado dentro de AuthProvider");
  }
  return ctx;
}
