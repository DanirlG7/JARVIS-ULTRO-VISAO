import React, { useEffect, useState } from "react";
import { AlertTriangle, Lock, RefreshCw, ShieldCheck, WifiOff } from "lucide-react";
import { ApiError, CoreOfflineError, RateLimitError, UnauthorizedError } from "@/api/client";
import { MoonHorizon } from "@/components/ui/moon-horizon";
import { useAuth } from "@/context/AuthContext";
import { type PersonaMode, usePersona } from "@/context/PersonaThemeContext";

const PERSONAS: PersonaMode[] = ["JARVIS", "ULTRON", "VISAO"];

export const LoginPage: React.FC = () => {
  const { coreStatus, login, refreshHealth } = useAuth();
  const { persona, setPersona, theme, allThemes } = usePersona();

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
        setError("Núcleo offline: verifique se o 01-cloud-core está ativo em 127.0.0.1:8080.");
      } else if (err instanceof RateLimitError) {
        setLockSeconds(err.retryAfterSeconds);
        setError(err.message);
      } else if (err instanceof UnauthorizedError) {
        setError("Usuário ou senha inválidos. Verifique as credenciais configuradas no .env.");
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
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-black px-4 py-10 text-white">
      <MoonHorizon />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/10 bg-[#08080f]/85 p-6 shadow-2xl backdrop-blur-xl">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">{theme.title}</h1>
            <p className="mt-1 text-xs text-neutral-400">{theme.subtitle}</p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              coreStatus === "online"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : coreStatus === "offline"
                ? "border-red-500/30 bg-red-500/10 text-red-300"
                : "border-amber-500/30 bg-amber-500/10 text-amber-200"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                coreStatus === "online"
                  ? "bg-emerald-400"
                  : coreStatus === "offline"
                  ? "bg-red-400"
                  : "bg-amber-400 animate-pulse"
              }`}
            />
            {coreStatus === "online"
              ? "Núcleo online"
              : coreStatus === "offline"
              ? "Núcleo offline"
              : "Verificando"}
          </span>
        </div>

        <div className="mb-5 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-black/50 p-1">
          {PERSONAS.map((mode) => {
            const active = persona === mode;
            const itemTheme = allThemes[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setPersona(mode)}
                className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                  active
                    ? itemTheme.accentPill + " border"
                    : "border border-transparent text-neutral-400 hover:text-white"
                }`}
              >
                {itemTheme.shortName}
              </button>
            );
          })}
        </div>

        {coreStatus === "offline" && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-medium">
                <WifiOff className="h-4 w-4 shrink-0 text-red-400" />
                <span>Núcleo inacessível</span>
              </div>
              <button
                type="button"
                onClick={() => void handleRetryHealth()}
                disabled={checkingHealth}
                className="inline-flex items-center gap-1 rounded-lg border border-red-400/30 bg-black/40 px-2.5 py-1 text-[11px] text-red-200 transition hover:bg-black/70 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${checkingHealth ? "animate-spin" : ""}`} />
                Reconectar
              </button>
            </div>
            <p className="mt-1.5 text-neutral-300">
              O backend 01-cloud-core não respondeu em /api/health. Inicie o Docker local para entrar.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="hud-username" className="mb-1.5 block text-xs font-medium text-neutral-300">
              Usuário
            </label>
            <input
              id="hud-username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="daniel"
              className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label htmlFor="hud-password" className="mb-1.5 block text-xs font-medium text-neutral-300">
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
              className="w-full rounded-xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-neutral-300">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 accent-indigo-500"
            />
            <span>Manter conectado neste dispositivo</span>
          </label>

          <button
            type="submit"
            disabled={submitting || lockSeconds > 0 || !username.trim() || !password}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${theme.activeButton}`}
          >
            <Lock className="h-4 w-4" />
            {submitting
              ? "Autenticando..."
              : lockSeconds > 0
              ? `Aguarde ${lockSeconds}s`
              : "Entrar no chat"}
          </button>
        </form>

        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5 font-mono text-[11px] text-neutral-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            JWT HS256
          </span>
          <span>Proxy local · 127.0.0.1</span>
        </div>
      </div>
    </div>
  );
};
