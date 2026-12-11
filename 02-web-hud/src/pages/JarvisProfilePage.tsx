import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import {
  type AccentTheme,
  type ComplexityLevel,
  hudApi,
  type PersonaProfile,
  type SarcasmLevel,
  type VerbosityLevel,
} from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { usePersona } from "../context/PersonaThemeContext";

const COMPLEXITIES: ComplexityLevel[] = ["LOW", "NORMAL", "MEDIUM", "CRITICAL"];
const VERBOSITIES: Array<{ value: VerbosityLevel; label: string }> = [
  { value: "CONCISE", label: "Conciso (1-3 linhas em comandos)" },
  { value: "BALANCED", label: "Equilibrado" },
  { value: "DETAILED", label: "Detalhado" },
];
const SARCASM_LEVELS: Array<{ value: SarcasmLevel; label: string }> = [
  { value: "NONE", label: "Nenhum" },
  { value: "SURGICAL", label: "Cirurgico (so com alerta real)" },
  { value: "HIGH", label: "Alto" },
];

export const JarvisProfilePage: React.FC = () => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [profiles, setProfiles] = useState<PersonaProfile[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>("jarvis");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [accentTheme, setAccentTheme] = useState<AccentTheme>("CYAN");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [temperature, setTemperature] = useState(0.3);
  const [maxOutputTokens, setMaxOutputTokens] = useState(1024);
  const [defaultComplexity, setDefaultComplexity] = useState<ComplexityLevel>("NORMAL");
  const [sensitiveByDefault, setSensitiveByDefault] = useState(false);
  const [tone, setTone] = useState("");
  const [verbosity, setVerbosity] = useState<VerbosityLevel>("CONCISE");
  const [sarcasmLevel, setSarcasmLevel] = useState<SarcasmLevel>("SURGICAL");
  const [addressing, setAddressing] = useState("");
  const [userContext, setUserContext] = useState("");

  function hydrateForm(profile: PersonaProfile) {
    setDisplayName(profile.displayName);
    setSubtitle(profile.subtitle);
    setAccentTheme(profile.accentTheme);
    setSystemPrompt(profile.systemPrompt);
    setTemperature(Number(profile.temperature));
    setMaxOutputTokens(profile.maxOutputTokens);
    setDefaultComplexity(profile.defaultComplexity);
    setSensitiveByDefault(profile.sensitiveByDefault);
    setTone(profile.tone);
    setVerbosity(profile.verbosity);
    setSarcasmLevel(profile.sarcasmLevel);
    setAddressing(profile.addressing);
    setUserContext(profile.userContext);
  }

  const loadProfiles = useCallback(
    async (slugToSelect: string) => {
      setLoading(true);
      setError(null);
      try {
        const list = await hudApi.listPersonas();
        setProfiles(list);
        const match = list.find((p) => p.slug === slugToSelect) || list[0];
        if (match) {
          setSelectedSlug(match.slug);
          hydrateForm(match);
        }
      } catch (err) {
        handleApiError(err);
        setError(err instanceof Error ? err.message : "Erro ao carregar perfis.");
      } finally {
        setLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    void loadProfiles("jarvis");
  }, [loadProfiles]);

  function selectProfile(slug: string) {
    setNotice(null);
    setError(null);
    setSelectedSlug(slug);
    const found = profiles.find((p) => p.slug === slug);
    if (found) {
      hydrateForm(found);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const updated = await hudApi.updatePersona(selectedSlug, {
        displayName: displayName.trim(),
        subtitle: subtitle.trim(),
        accentTheme,
        systemPrompt: systemPrompt.trim(),
        temperature: Number(temperature),
        maxOutputTokens: Number(maxOutputTokens),
        defaultComplexity,
        sensitiveByDefault,
        tone: tone.trim(),
        verbosity,
        sarcasmLevel,
        addressing: addressing.trim(),
        userContext: userContext.trim(),
        active: true,
      });
      setProfiles((prev) => prev.map((p) => (p.slug === updated.slug ? updated : p)));
      hydrateForm(updated);
      setNotice(`Perfil ${updated.displayName} salvo no Postgres.`);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao salvar perfil.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setError(null);
    setNotice(null);
    setResetting(true);
    try {
      const restored = await hudApi.resetPersona(selectedSlug);
      setProfiles((prev) => prev.map((p) => (p.slug === restored.slug ? restored : p)));
      hydrateForm(restored);
      setNotice(`Perfil ${restored.displayName} restaurado para os padroes originais.`);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao restaurar perfil.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-mono text-base font-bold text-slate-100">
            <SlidersHorizontal className={`h-5 w-5 ${theme.accent}`} />
            <span>Perfil Operacional &amp; Cerebro ({selectedSlug.toUpperCase()})</span>
          </h2>
          <p className="text-xs text-slate-400">
            Personalize prompt, temperatura, tom e ficha livre de contexto (foco amplo e fuso America/Cuiaba). Perfis de U.L.T.R.O.N. e V.I.S.A.O. ja estao semeados para a proxima sessao.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profiles.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => selectProfile(p.slug)}
              className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                selectedSlug === p.slug
                  ? theme.badgeBg
                  : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
              }`}
            >
              {p.personaCode}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-950/40 p-3 text-xs text-red-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{notice}</span>
        </div>
      )}

      {loading && profiles.length === 0 ? (
        <p className="py-8 text-center font-mono text-xs text-slate-500">Carregando perfis...</p>
      ) : (
        <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="profile-display-name" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Nome de Exibicao
              </label>
              <input
                id="profile-display-name"
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label htmlFor="profile-subtitle" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Subtitulo / Papel
              </label>
              <input
                id="profile-subtitle"
                type="text"
                required
                maxLength={160}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>
          </div>

          <div>
            <label htmlFor="profile-system-prompt" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
              System Prompt (Editavel)
            </label>
            <textarea
              id="profile-system-prompt"
              rows={7}
              required
              maxLength={12000}
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className={`w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div>
              <label htmlFor="profile-temperature" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Temperatura ({temperature.toFixed(2)})
              </label>
              <input
                id="profile-temperature"
                type="number"
                step="0.05"
                min="0"
                max="2"
                required
                value={temperature}
                onChange={(e) => setTemperature(Number(e.target.value))}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label htmlFor="profile-max-tokens" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Max Output Tokens
              </label>
              <input
                id="profile-max-tokens"
                type="number"
                min="64"
                max="8192"
                required
                value={maxOutputTokens}
                onChange={(e) => setMaxOutputTokens(Number(e.target.value))}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label htmlFor="profile-complexity" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Complexidade Padrao
              </label>
              <select
                id="profile-complexity"
                value={defaultComplexity}
                onChange={(e) => setDefaultComplexity(e.target.value as ComplexityLevel)}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {COMPLEXITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="inline-flex w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={sensitiveByDefault}
                  onChange={(e) => setSensitiveByDefault(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900"
                />
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                <span>Sensivel por padrao (Ollama)</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <div className="md:col-span-2">
              <label htmlFor="profile-tone" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Tom / Estilo
              </label>
              <input
                id="profile-tone"
                type="text"
                required
                maxLength={120}
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label htmlFor="profile-verbosity" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Verbosidade
              </label>
              <select
                id="profile-verbosity"
                value={verbosity}
                onChange={(e) => setVerbosity(e.target.value as VerbosityLevel)}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {VERBOSITIES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="profile-sarcasm" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Sarcasmo
              </label>
              <select
                id="profile-sarcasm"
                value={sarcasmLevel}
                onChange={(e) => setSarcasmLevel(e.target.value as SarcasmLevel)}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {SARCASM_LEVELS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label htmlFor="profile-addressing" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
                Tratamento
              </label>
              <input
                id="profile-addressing"
                type="text"
                required
                maxLength={80}
                value={addressing}
                onChange={(e) => setAddressing(e.target.value)}
                className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div className="md:col-span-2 flex items-end justify-end">
              {sensitiveByDefault && (
                <StatusPill label="Modo Fail-Closed Local Ativo no Perfil" tone="emerald" />
              )}
            </div>
          </div>

          <div>
            <label htmlFor="profile-user-context" className="mb-1 block font-mono text-[11px] uppercase text-slate-400">
              Ficha de Contexto (Atuacao Livre / Oportunidades / Cuidados / America/Cuiaba)
            </label>
            <textarea
              id="profile-user-context"
              rows={5}
              required
              maxLength={8000}
              value={userContext}
              onChange={(e) => setUserContext(e.target.value)}
              className={`w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs leading-relaxed text-slate-100 focus:outline-none focus:ring-2 ${theme.ring}`}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Nao inclua senhas, tokens ou extratos nesta ficha caso use provedores externos (FREE_POOL).
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={resetting || saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 font-mono text-xs text-slate-300 hover:border-slate-500 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting ? "Restaurando..." : "Restaurar Padrao"}
            </button>

            <button
              type="submit"
              disabled={saving || resetting}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2 font-mono text-xs font-semibold transition disabled:opacity-50 ${theme.buttonBg}`}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Salvando..." : "Salvar Perfil"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
