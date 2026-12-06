import React, { useEffect, useState } from "react";
import { usePersona } from "../context/PersonaThemeContext";
import {
  checkHealth,
  getDefaultApiUrl,
  getStoredApiUrl,
  HudApiError,
  login,
  normalizeBaseUrl,
  setStoredApiUrl,
} from "../api/client";

interface LoginPageProps {
  onSuccess: (username: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess }) => {
  const { theme } = usePersona();
  const [username, setUsername] = useState("daniel");
  const [password, setPassword] = useState("");
  const [persistDevice, setPersistDevice] = useState(false);
  const [apiUrl, setApiUrl] = useState(() => getStoredApiUrl());
  const [showNetworkConfig, setShowNetworkConfig] = useState(() => Boolean(getStoredApiUrl()));
  const [healthState, setHealthState] = useState<"checking" | "online" | "offline">("checking");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const probeServer = async (targetUrl?: string) => {
    setHealthState("checking");
    try {
      const normalized = normalizeBaseUrl(targetUrl ?? apiUrl);
      const ok = await checkHealth(normalized);
      setHealthState(ok ? "online" : "offline");
    } catch {
      setHealthState("offline");
    }
  };

  useEffect(() => {
    void probeServer();
  }, []);

  const handleSaveApiUrl = () => {
    setError(null);
    try {
      const normalized = setStoredApiUrl(apiUrl);
      setApiUrl(normalized);
      void probeServer(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : "URL invalida");
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const normalized = setStoredApiUrl(apiUrl);
      setApiUrl(normalized);
      const res = await login(username.trim(), password, persistDevice, normalized);
      onSuccess(res.username);
    } catch (err) {
      if (err instanceof HudApiError) {
        if (err.offline) {
          setHealthState("offline");
          setError("Núcleo offline: verifique se o Docker no PC esta ligado e na mesma rede Wi-Fi.");
        } else if (err.status === 429) {
          const waitText = err.retryAfterSeconds ? ` Aguarde ${err.retryAfterSeconds}s.` : "";
          setError(`Muitas tentativas de login.${waitText}`);
        } else if (err.status === 401) {
          setError("Usuario ou senha invalidos.");
        } else {
          setError(err.message);
        }
      } else {
        setError(err instanceof Error ? err.message : "Erro ao autenticar");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-2xl">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div>
            <p className={`text-xs font-semibold tracking-widest ${theme.accent}`}>
              {theme.label}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">Acesso ao Núcleo</h1>
            <p className="mt-1 text-xs text-slate-400">
              Autenticacao JWT stateless • Plano B1 / Oracle
            </p>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
              healthState === "online"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                : healthState === "offline"
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : "border-slate-700 bg-slate-800 text-slate-300"
            }`}
          >
            {healthState === "online"
              ? "Núcleo online"
              : healthState === "offline"
                ? "Núcleo offline"
                : "Conectando..."}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="hud-user" className="mb-1 block text-xs font-medium text-slate-300">
              Usuario
            </label>
            <input
              id="hud-user"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <div>
            <label htmlFor="hud-pass" className="mb-1 block text-xs font-medium text-slate-300">
              Senha
            </label>
            <input
              id="hud-pass"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={persistDevice}
              onChange={(e) => setPersistDevice(e.target.checked)}
              className="rounded border-slate-700 bg-slate-950"
            />
            Manter sessao salva neste aparelho (recomendado apenas no APK pessoal)
          </label>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3">
            <button
              type="button"
              onClick={() => setShowNetworkConfig((prev) => !prev)}
              className="flex w-full items-center justify-between text-xs font-medium text-slate-300"
            >
              <span>Endereco do Núcleo (LAN / HTTPS)</span>
              <span className="text-slate-500">{showNetworkConfig ? "Ocultar" : "Editar"}</span>
            </button>

            {showNetworkConfig && (
              <div className="mt-3 space-y-2">
                <input
                  type="url"
                  placeholder="Ex.: http://192.168.1.100:8080 ou https://..."
                  value={apiUrl}
                  onChange={(e) => setApiUrl(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
                />
                <p className="text-[11px] text-slate-400">
                  No APK celular na rede Wi-Fi, informe <code>http://IP_DO_PC:8080</code>. Em dev local no PC, deixe vazio.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSaveApiUrl}
                    className="rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    Salvar e testar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const def = getDefaultApiUrl();
                      setApiUrl(def);
                      setStoredApiUrl(def);
                      void probeServer(def);
                    }}
                    className="rounded-md border border-slate-800 px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200"
                  >
                    Padrao
                  </button>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${theme.button}`}
          >
            {submitting ? "Autenticando..." : "Entrar no HUD"}
          </button>
        </form>
      </div>
    </main>
  );
};
