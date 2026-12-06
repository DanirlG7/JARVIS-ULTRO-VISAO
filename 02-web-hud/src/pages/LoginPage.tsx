import React, { useEffect, useState } from "react";
import { AlertTriangle, Lock, RefreshCw, ShieldCheck, Terminal, WifiOff } from "lucide-react";
import { ApiError, CoreOfflineError, RateLimitError, UnauthorizedError } from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { type PersonaMode, usePersona } from "../context/PersonaThemeContext";

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

export const LoginPage: React.FC = () => {
  const { coreStatus, login, refreshHealth } = useAuth();
  const { persona, setPersona, theme } = usePersona();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || lockSeconds > 0) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      if (err instanceof CoreOfflineError) {
        setError("Nucleo offline: verifique se o container 01-cloud-core esta ativo em 127.0.0.1:8080.");
      } else if (err instanceof RateLimitError) {
        setLockSeconds(err.retryAfterSeconds);
        setError(err.message);
      } else if (err instanceof UnauthorizedError) {
        setError("Credenciais invalidas. Verifique usuario e senha configurados no .env.");
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Falha inesperada ao autenticar.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRetryHealth() {
    setCheckingHealth(true);
    await refreshHealth();
    setCheckingHealth(false);
  }

  return (
    <div className="hud-grid-bg flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-2xl shadow-black/60 backdrop-blur">
        <div className="mb-6 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-slate-400">
              <Terminal className={`h-4 w-4 ${theme.accent}`} />
              <span>Sistema Distribuido Multi-IA</span>
            </div>
            <h1 className={`mt-1 text-xl font-bold tracking-tight ${theme.accent}`}>
              {theme.label}
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">{theme.subtitle}</p>
          </div>
          <StatusPill
            label={
              coreStatus === "online"
                ? "Nucleo online"
                : coreStatus === "offline"
                ? "Nucleo offline"
                : "Verificando..."
            }
            tone={coreStatus === "online" ? "emerald" : coreStatus === "offline" ? "red" : "amber"}
            pulse={coreStatus === "checking"}
          />
        </div>

        <div className="mb-5 grid grid-cols-3 gap-2">
          {PERSONAS.map((mode) => {
            const active = persona === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setPersona(mode)}
                className={`rounded-lg border px-2 py-1.5 font-mono text-xs font-semibold transition ${
                  active
                    ? `${theme.badgeBg} ring-1 ring-current`
                    : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>

        {coreStatus === "offline" && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-red-300">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>Nucleo offline (modo B1 local)</span>
              </div>
              <button
                type="button"
                onClick={handleRetryHealth}
                disabled={checkingHealth}
                className="inline-flex items-center gap-1 rounded-md border border-red-400/40 bg-red-900/50 px-2 py-1 font-mono text-[11px] hover:bg-red-800/60 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${checkingHealth ? "animate-spin" : ""}`} />
                Reconectar
              </button>
            </div>
            <p className="mt-1.5 text-red-200/80">
              O backend Java (`01-cloud-core`) nao respondeu em `/api/health`. Inicie o Docker local para autenticar.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 p-3 text-xs text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="hud-username" className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-400">
              Operador (HUD_ADMIN_USER)
            </label>
            <input
              id="hud-username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="daniel"
              className={`w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <div>
            <label htmlFor="hud-password" className="mb-1.5 block font-mono text-xs uppercase tracking-wider text-slate-400">
              Senha
            </label>
            <input
              id="hud-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className={`w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <button
            type="submit"
            disabled={submitting || lockSeconds > 0 || !username.trim() || !password}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-mono text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${theme.buttonBg}`}
          >
            <Lock className="h-4 w-4" />
            {submitting
              ? "Autenticando..."
              : lockSeconds > 0
              ? `Bloqueado (${lockSeconds}s)`
              : "Entrar no HUD"}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-slate-800 pt-4 font-mono text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
            JWT HS256 (sessionStorage)
          </span>
          <span>localhost + proxy Vite (ADR-016)</span>
        </div>
      </div>
    </div>
  );
};
