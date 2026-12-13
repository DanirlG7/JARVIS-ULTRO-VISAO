import React, { useEffect, useState } from "react";
import { AlertTriangle, Lock, RefreshCw, ShieldCheck, WifiOff } from "lucide-react";
import { ApiError, CoreOfflineError, RateLimitError, UnauthorizedError } from "../api/client";
import { HoloCube } from "../components/HoloCube";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { type PersonaMode, usePersona } from "../context/PersonaThemeContext";

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

export const LoginPage: React.FC = () => {
  const { coreStatus, login, refreshHealth } = useAuth();
  const { persona, setPersona, theme } = usePersona();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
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
      await login(username.trim(), password, rememberMe);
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
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <HoloCube />
            <div className="min-w-0">
              <div className="hud-eyebrow">SISTEMA DISTRIBUIDO MULTI-IA</div>
              <h1 className="hud-heading mt-0.5 text-lg font-bold tracking-tight">{theme.label}</h1>
              <p className="truncate font-mono text-[11px] text-[var(--muted-foreground)]">
                {theme.subtitle}
              </p>
            </div>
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
            pulse={coreStatus === "online" || coreStatus === "checking"}
          />
        </div>

        <div className="mb-5 grid grid-cols-3 gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-1">
          {PERSONAS.map((mode) => {
            const active = persona === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setPersona(mode)}
                className={`font-hud rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                    : "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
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
            className="mb-4 rounded-xl border border-[var(--error)]/40 border-l-4 border-l-[var(--error)] bg-[var(--content)] p-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[var(--error)]">
                <WifiOff className="h-4 w-4 shrink-0" />
                <span>Nucleo offline (modo B1 local)</span>
              </div>
              <button
                type="button"
                onClick={handleRetryHealth}
                disabled={checkingHealth}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--error)]/45 bg-[var(--error)]/12 px-2.5 py-1 font-mono text-[11px] text-[var(--error)] hover:bg-[var(--error)]/20 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${checkingHealth ? "animate-spin" : ""}`} />
                Reconectar
              </button>
            </div>
            <p className="mt-1.5 text-[var(--muted-foreground)]">
              O backend Java (`01-cloud-core`) nao respondeu em `/api/health`. Inicie o Docker local para autenticar.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-[var(--warning)]/45 bg-[var(--content)] p-3 text-xs text-[var(--warning)]"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="hud-username"
              className="mb-1.5 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
            >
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
              className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <div>
            <label
              htmlFor="hud-password"
              className="mb-1.5 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
            >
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
              className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3.5 py-2.5 text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] hover:border-[var(--primary)]/50">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            <span>Manter conectado neste PC (salvar token local)</span>
          </label>

          <button
            type="submit"
            disabled={submitting || lockSeconds > 0 || !username.trim() || !password}
            className={`font-hud flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold tracking-wide transition disabled:cursor-not-allowed disabled:opacity-50 ${theme.buttonBg}`}
          >
            <Lock className="h-4 w-4" />
            {submitting
              ? "Autenticando..."
              : lockSeconds > 0
              ? `Bloqueado (${lockSeconds}s)`
              : "Entrar no HUD"}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-[var(--card-border)] pt-4 font-mono text-[11px] text-[var(--muted-foreground)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--success)]" />
            JWT HS256 ({rememberMe ? "localStorage" : "sessionStorage"})
          </span>
          <span>localhost + proxy Vite</span>
        </div>
      </div>
    </div>
  );
};
