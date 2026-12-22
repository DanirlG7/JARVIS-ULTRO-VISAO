import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { clearStoredSession, CoreOfflineError, hudApi, UnauthorizedError } from "@/api/client";

export type CoreStatus = "checking" | "online" | "offline";

type AuthContextValue = {
  coreStatus: CoreStatus;
  username: string;
  authBlocked: boolean;
  refreshHealth: () => Promise<boolean>;
  handleApiError: (err: unknown) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [coreStatus, setCoreStatus] = useState<CoreStatus>("checking");
  const [username, setUsername] = useState<string>("daniel");
  const [authBlocked, setAuthBlocked] = useState<boolean>(false);

  const syncStatus = useCallback(async (signal?: AbortSignal): Promise<boolean> => {
    try {
      await hudApi.checkHealth(signal);
      if (signal?.aborted) return false;
      setCoreStatus("online");

      try {
        const me = await hudApi.me(signal);
        if (signal?.aborted) return false;
        if (me.username) {
          setUsername(me.username);
        }
        setAuthBlocked(false);
      } catch (err) {
        if (signal?.aborted) return false;
        if (err instanceof CoreOfflineError) {
          setCoreStatus("offline");
          return false;
        }
        if (err instanceof UnauthorizedError) {
          setAuthBlocked(true);
        }
      }
      return true;
    } catch {
      if (signal?.aborted) return false;
      setCoreStatus("offline");
      return false;
    }
  }, []);

  const refreshHealth = useCallback(() => syncStatus(), [syncStatus]);

  const handleApiError = useCallback((err: unknown) => {
    if (err instanceof CoreOfflineError) {
      setCoreStatus("offline");
    } else if (err instanceof UnauthorizedError) {
      setAuthBlocked(true);
    }
  }, []);

  useEffect(() => {
    clearStoredSession();
    const controller = new AbortController();
    void syncStatus(controller.signal);

    const interval = window.setInterval(() => {
      void syncStatus();
    }, 30000);

    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [syncStatus]);

  return (
    <AuthContext.Provider
      value={{
        coreStatus,
        username,
        authBlocked,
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
