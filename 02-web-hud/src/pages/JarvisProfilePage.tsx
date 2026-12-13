import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  type AccentTheme,
  type ComplexityLevel,
  hudApi,
  type PersonaProfile,
  type RagChunkMatch,
  type RagStatusSnapshot,
  type SarcasmLevel,
  type UserPreferenceItem,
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

  const [preferences, setPreferences] = useState<UserPreferenceItem[]>([]);
  const [newPrefKey, setNewPrefKey] = useState("");
  const [newPrefCategory, setNewPrefCategory] = useState("OPERACIONAL");
  const [newPrefValue, setNewPrefValue] = useState("");
  const [newPrefSensitive, setNewPrefSensitive] = useState(false);
  const [ragStatus, setRagStatus] = useState<RagStatusSnapshot | null>(null);
  const [ragQuery, setRagQuery] = useState("");
  const [ragMatches, setRagMatches] = useState<RagChunkMatch[]>([]);
  const [ragBusy, setRagBusy] = useState(false);

  const loadLearningAndRag = useCallback(async () => {
    const [prefsResult, statusResult] = await Promise.allSettled([
      hudApi.listPreferences(),
      hudApi.getRagStatus(),
    ]);
    if (prefsResult.status === "fulfilled") {
      setPreferences(prefsResult.value);
    } else {
      handleApiError(prefsResult.reason);
      setPreferences([]);
    }
    if (statusResult.status === "fulfilled") {
      setRagStatus(statusResult.value);
    } else {
      handleApiError(statusResult.reason);
      setRagStatus(null);
    }
  }, [handleApiError]);

  async function handleTogglePreference(pref: UserPreferenceItem) {
    setError(null);
    try {
      await hudApi.togglePreference(pref.id, !pref.active);
      await loadLearningAndRag();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao atualizar preferencia.");
    }
  }

  async function handleDeletePreference(pref: UserPreferenceItem) {
    setError(null);
    try {
      await hudApi.deletePreference(pref.id);
      await loadLearningAndRag();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao excluir preferencia.");
    }
  }

  useEffect(() => {
    void loadLearningAndRag();
  }, [loadLearningAndRag]);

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div>
          <h2 className="hud-card-title">
            Perfil Operacional &amp; Cerebro ({selectedSlug.toUpperCase()})
          </h2>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            Personalize prompt, temperatura, tom e ficha livre de contexto (fuso America/Cuiaba).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-1">
          {profiles.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => selectProfile(p.slug)}
              className={`font-hud rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                selectedSlug === p.slug
                  ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                  : "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              }`}
            >
              {p.personaCode}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-[var(--error)]/45 bg-[var(--card)] p-3 text-xs text-[var(--error)]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[var(--success)]/45 bg-[var(--card)] p-3 text-xs text-[var(--success)]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {loading && profiles.length === 0 ? (
        <p className="py-10 text-center font-mono text-xs text-[var(--muted-foreground)]">
          Carregando perfis...
        </p>
      ) : (
        <form
          onSubmit={handleSave}
          className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
        >
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5 md:grid-cols-2">
            <div>
              <label
                htmlFor="profile-display-name"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Nome de Exibicao
              </label>
              <input
                id="profile-display-name"
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label
                htmlFor="profile-subtitle"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Subtitulo / Papel
              </label>
              <input
                id="profile-subtitle"
                type="text"
                required
                maxLength={160}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="profile-system-prompt"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                System Prompt (Editavel)
              </label>
              <textarea
                id="profile-system-prompt"
                rows={7}
                required
                maxLength={12000}
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 font-mono text-xs leading-relaxed text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5 md:grid-cols-4">
            <div>
              <label
                htmlFor="profile-temperature"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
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
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label
                htmlFor="profile-max-tokens"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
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
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label
                htmlFor="profile-complexity"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Complexidade Padrao
              </label>
              <select
                id="profile-complexity"
                value={defaultComplexity}
                onChange={(e) => setDefaultComplexity(e.target.value as ComplexityLevel)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {COMPLEXITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="inline-flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--foreground)] hover:border-[var(--success)]/50">
                <input
                  type="checkbox"
                  checked={sensitiveByDefault}
                  onChange={(e) => setSensitiveByDefault(e.target.checked)}
                  className="h-4 w-4 accent-[var(--success)]"
                />
                <Lock className="h-3.5 w-3.5 text-[var(--success)]" />
                <span>Sensivel por padrao (Ollama)</span>
              </label>
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="profile-tone"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Tom / Estilo
              </label>
              <input
                id="profile-tone"
                type="text"
                required
                maxLength={120}
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div>
              <label
                htmlFor="profile-verbosity"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Verbosidade
              </label>
              <select
                id="profile-verbosity"
                value={verbosity}
                onChange={(e) => setVerbosity(e.target.value as VerbosityLevel)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {VERBOSITIES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="profile-sarcasm"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Sarcasmo
              </label>
              <select
                id="profile-sarcasm"
                value={sarcasmLevel}
                onChange={(e) => setSarcasmLevel(e.target.value as SarcasmLevel)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              >
                {SARCASM_LEVELS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="profile-addressing"
                className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
              >
                Tratamento
              </label>
              <input
                id="profile-addressing"
                type="text"
                required
                maxLength={80}
                value={addressing}
                onChange={(e) => setAddressing(e.target.value)}
                className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
              />
            </div>

            <div className="flex items-end justify-end md:col-span-3">
              {sensitiveByDefault && (
                <StatusPill label="Modo Fail-Closed Local Ativo no Perfil" tone="emerald" />
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5">
            <label
              htmlFor="profile-user-context"
              className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
            >
              Ficha de Contexto (Atuacao Livre / Oportunidades / Cuidados / America/Cuiaba)
            </label>
            <textarea
              id="profile-user-context"
              rows={5}
              required
              maxLength={8000}
              value={userContext}
              onChange={(e) => setUserContext(e.target.value)}
              className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 font-mono text-xs leading-relaxed text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
            />
            <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">
              Nao inclua senhas, tokens ou extratos nesta ficha caso use provedores externos (FREE_POOL).
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--card-border)] pt-3">
            <button
              type="button"
              onClick={() => void handleReset()}
              disabled={resetting || saving}
              className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] px-4 py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--foreground)] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting ? "Restaurando..." : "Restaurar Padrao"}
            </button>

            <button
              type="submit"
              disabled={saving || resetting}
              className={`font-hud inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold transition disabled:opacity-50 ${theme.buttonBg}`}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Salvando..." : "Salvar Perfil"}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="tilt-surface space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
            <h3 className="hud-card-title">Aprendizado Continuo (`user_preferences`)</h3>
            <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
              {preferences.length} regra(s)
            </span>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newPrefKey.trim() || !newPrefValue.trim()) return;
              setError(null);
              try {
                await hudApi.savePreference({
                  prefKey: newPrefKey.trim(),
                  category: newPrefCategory.trim() || "OPERACIONAL",
                  prefValue: newPrefValue.trim(),
                  source: "MANUAL",
                  sensitive: newPrefSensitive,
                });
                setNewPrefKey("");
                setNewPrefValue("");
                await loadLearningAndRag();
              } catch (err) {
                handleApiError(err);
                setError(err instanceof Error ? err.message : "Erro ao salvar preferencia.");
              }
            }}
            className="space-y-2 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                aria-label="Chave da Preferencia"
                placeholder="ex: horario_foco"
                value={newPrefKey}
                onChange={(e) => setNewPrefKey(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
              />
              <input
                type="text"
                aria-label="Categoria da Preferencia"
                placeholder="ESTILO | OPERACIONAL"
                value={newPrefCategory}
                onChange={(e) => setNewPrefCategory(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
              />
            </div>
            <input
              type="text"
              aria-label="Valor da Preferencia"
              placeholder="Prefere alertas de prazo pela manha e respostas diretas"
              value={newPrefValue}
              onChange={(e) => setNewPrefValue(e.target.value)}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                <input
                  type="checkbox"
                  checked={newPrefSensitive}
                  onChange={(e) => setNewPrefSensitive(e.target.checked)}
                  className="accent-[var(--success)]"
                />
                <span>Sensivel (somente local)</span>
              </label>
              <button
                type="submit"
                className={`font-hud inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-semibold ${theme.buttonBg}`}
              >
                <Plus className="h-3.5 w-3.5" />
                Salvar Preferencia
              </button>
            </div>
          </form>

          {preferences.length === 0 ? (
            <p className="py-3 text-center text-xs text-[var(--muted-foreground)]">
              Nenhuma preferencia aprendida ou cadastrada ainda.
            </p>
          ) : (
            <ul className="space-y-2">
              {preferences.map((pref) => (
                <li
                  key={pref.id}
                  className="flow-card flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-2.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-[var(--muted-foreground)]">
                      <span className="font-bold text-[var(--foreground)]">{pref.prefKey}</span>
                      <span>[{pref.category}]</span>
                      <span>{pref.source}</span>
                      <span>conf={pref.confidence.toFixed(2)}</span>
                      <span>x{pref.reinforcementCount}</span>
                      {pref.sensitive && <StatusPill label="SENSITIVE" tone="amber" />}
                    </div>
                    <p
                      className={
                        pref.active
                          ? "text-[var(--foreground)]"
                          : "line-through text-[var(--muted-foreground)]"
                      }
                    >
                      {pref.prefValue}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleTogglePreference(pref)}
                      className="font-hud rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 text-[10px] font-semibold text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--foreground)]"
                    >
                      {pref.active ? "Ativa" : "Inativa"}
                    </button>
                    <button
                      type="button"
                      aria-label={`Excluir preferencia ${pref.prefKey}`}
                      onClick={() => void handleDeletePreference(pref)}
                      className="rounded-lg border border-[var(--error)]/35 p-1 text-[var(--error)] hover:bg-[var(--error)]/15"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="tilt-surface space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
            <h3 className="hud-card-title">Base RAG `pgvector` (`04-knowledge-base`)</h3>
            <button
              type="button"
              disabled={ragBusy}
              onClick={async () => {
                setRagBusy(true);
                setError(null);
                try {
                  const res = await hudApi.reindexRag();
                  setNotice(
                    `RAG indexado (${res.mode}): ${res.indexedChunks} novos chunks, ${res.skippedUnchangedChunks} inalterados.`
                  );
                  await loadLearningAndRag();
                } catch (err) {
                  handleApiError(err);
                  setError(err instanceof Error ? err.message : "Erro ao indexar RAG.");
                } finally {
                  setRagBusy(false);
                }
              }}
              className="font-hud inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-[11px] font-semibold text-[var(--muted-foreground)] hover:border-[var(--warning)] hover:text-[var(--warning)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${ragBusy ? "animate-spin" : ""}`} />
              <span>Reindexar Base</span>
            </button>
          </div>

          {ragStatus && (
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-2.5">
                <div className="font-hud text-[10px] uppercase text-[var(--muted-foreground)]">Chunks</div>
                <div className="font-display text-lg font-bold text-[var(--primary)]">
                  {ragStatus.totalChunks}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-2.5">
                <div className="font-hud text-[10px] uppercase text-[var(--muted-foreground)]">Arquivos</div>
                <div className="font-display text-lg font-bold text-[var(--foreground)]">
                  {ragStatus.distinctFiles}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-2.5">
                <div className="font-hud text-[10px] uppercase text-[var(--muted-foreground)]">Backend</div>
                <div className="truncate font-mono text-xs font-bold text-[var(--success)]">
                  {ragStatus.postgresVectorEnabled ? "pgvector HNSW" : "H2/Fallback"}
                </div>
              </div>
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!ragQuery.trim()) return;
              setRagBusy(true);
              try {
                const res = await hudApi.searchRag(ragQuery.trim(), 4);
                setRagMatches(res.matches);
              } catch (err) {
                handleApiError(err);
                setError(err instanceof Error ? err.message : "Erro ao buscar no RAG.");
              } finally {
                setRagBusy(false);
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              aria-label="Consulta na Base RAG"
              placeholder="Buscar conhecimento em 04-knowledge-base..."
              value={ragQuery}
              onChange={(e) => setRagQuery(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60 focus:border-[var(--warning)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={ragBusy || !ragQuery.trim()}
              className="font-hud inline-flex items-center gap-1 rounded-xl border border-[var(--warning)]/50 bg-[var(--warning)]/15 px-3 py-1.5 text-[11px] font-semibold text-[var(--warning)] hover:bg-[var(--warning)]/25 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" />
              Buscar
            </button>
          </form>

          {ragMatches.length > 0 && (
            <ul className="space-y-2">
              {ragMatches.map((m) => (
                <li
                  key={`${m.id}-${m.chunkIndex}`}
                  className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-[var(--warning)]">
                    <span>
                      [{m.pillar}] {m.filePath}#{m.chunkIndex}
                    </span>
                    <span>sim={m.similarity.toFixed(2)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--foreground)]">{m.contentChunk}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
