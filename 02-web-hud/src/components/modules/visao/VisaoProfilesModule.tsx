import React, { useCallback, useEffect, useState } from "react";
import { Lock, RotateCcw, Save } from "lucide-react";
import {
  type AccentTheme,
  type ComplexityLevel,
  hudApi,
  type PersonaProfile,
  type SarcasmLevel,
  type VerbosityLevel,
} from "@/api/client";
import { extractErrorMessage, ModuleShell } from "@/components/modules/ModuleShell";
import { useAuth } from "@/context/AuthContext";
import { usePersona } from "@/context/PersonaThemeContext";

export const VisaoProfilesModule: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [profiles, setProfiles] = useState<PersonaProfile[]>([]);
  const [selectedSlug, setSelectedSlug] = useState("jarvis");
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

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function hydrateForm(p: PersonaProfile) {
    setDisplayName(p.displayName);
    setSubtitle(p.subtitle);
    setAccentTheme(p.accentTheme);
    setSystemPrompt(p.systemPrompt);
    setTemperature(Number(p.temperature));
    setMaxOutputTokens(p.maxOutputTokens);
    setDefaultComplexity(p.defaultComplexity);
    setSensitiveByDefault(p.sensitiveByDefault);
    setTone(p.tone);
    setVerbosity(p.verbosity);
    setSarcasmLevel(p.sarcasmLevel);
    setAddressing(p.addressing);
    setUserContext(p.userContext);
  }

  const loadProfiles = useCallback(
    async (slug: string) => {
      setLoading(true);
      setError(null);
      try {
        const list = await hudApi.listPersonas();
        setProfiles(list);
        const match = list.find((p) => p.slug === slug) || list[0];
        if (match) {
          setSelectedSlug(match.slug);
          hydrateForm(match);
        }
      } catch (err) {
        handleApiError(err);
        setError(extractErrorMessage(err, "Erro ao carregar perfis."));
      } finally {
        setLoading(false);
      }
    },
    [handleApiError]
  );

  useEffect(() => {
    void loadProfiles("jarvis");
  }, [loadProfiles]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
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
      setError(extractErrorMessage(err, "Falha ao salvar perfil."));
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setResetting(true);
    setError(null);
    try {
      const restored = await hudApi.resetPersona(selectedSlug);
      setProfiles((prev) => prev.map((p) => (p.slug === restored.slug ? restored : p)));
      hydrateForm(restored);
      setNotice(`Perfil ${restored.displayName} restaurado ao padrão original.`);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao restaurar perfil."));
    } finally {
      setResetting(false);
    }
  }

  return (
    <ModuleShell
      title={`Perfil Operacional & Cérebro (${selectedSlug.toUpperCase()})`}
      subtitle="Personalize prompt, temperatura, tom e ficha livre de contexto (fuso America/Cuiaba)."
      eyebrow="V.I.S.Ã.O. // CALIBRAÇÃO DE PERSONAS"
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void loadProfiles(selectedSlug)}
      onClose={onClose}
      headerExtra={
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-1">
          {profiles.map((p) => (
            <button
              key={p.slug}
              type="button"
              onClick={() => {
                setSelectedSlug(p.slug);
                hydrateForm(p);
                setNotice(null);
              }}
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
      }
    >
      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5 md:grid-cols-2">
          <div>
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Nome de Exibição
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>
          <div>
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Subtítulo / Papel
            </label>
            <input
              type="text"
              required
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>
          <div className="md:col-span-2">
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              System Prompt (Editável)
            </label>
            <textarea
              rows={5}
              required
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className={`w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs leading-relaxed text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5 md:grid-cols-4">
          <div>
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Temperatura ({temperature.toFixed(2)})
            </label>
            <input
              type="number"
              step="0.05"
              min={0}
              max={2}
              value={temperature}
              onChange={(e) => setTemperature(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
          </div>
          <div>
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Max Output Tokens
            </label>
            <input
              type="number"
              min={64}
              max={8192}
              value={maxOutputTokens}
              onChange={(e) => setMaxOutputTokens(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
          </div>
          <div>
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Complexidade Padrão
            </label>
            <select
              value={defaultComplexity}
              onChange={(e) => setDefaultComplexity(e.target.value as ComplexityLevel)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            >
              <option value="LOW">LOW</option>
              <option value="NORMAL">NORMAL</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
          </div>
          <div className="flex items-end">
            <label className="inline-flex w-full cursor-pointer items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs">
              <input
                type="checkbox"
                checked={sensitiveByDefault}
                onChange={(e) => setSensitiveByDefault(e.target.checked)}
                className="h-4 w-4 accent-[var(--success)]"
              />
              <Lock className="h-3.5 w-3.5 text-[var(--success)]" />
              <span>Sensível padrão</span>
            </label>
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Tom / Estilo
            </label>
            <input
              type="text"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--foreground)]"
            />
          </div>
          <div>
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Verbosidade
            </label>
            <select
              value={verbosity}
              onChange={(e) => setVerbosity(e.target.value as VerbosityLevel)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            >
              <option value="CONCISE">Conciso</option>
              <option value="BALANCED">Equilibrado</option>
              <option value="DETAILED">Detalhado</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Sarcasmo
            </label>
            <select
              value={sarcasmLevel}
              onChange={(e) => setSarcasmLevel(e.target.value as SarcasmLevel)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            >
              <option value="NONE">Nenhum</option>
              <option value="SURGICAL">Cirúrgico</option>
              <option value="HIGH">Alto</option>
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5">
          <label className="mb-1 block font-hud text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Ficha de Contexto (Atuação Livre / Oportunidades / Cuidados / America/Cuiaba)
          </label>
          <textarea
            rows={3}
            value={userContext}
            onChange={(e) => setUserContext(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 font-mono text-xs leading-relaxed text-[var(--foreground)]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--card-border)] pt-3">
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={resetting || saving}
            className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] px-4 py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:border-[var(--primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restaurar Padrão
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
    </ModuleShell>
  );
};
