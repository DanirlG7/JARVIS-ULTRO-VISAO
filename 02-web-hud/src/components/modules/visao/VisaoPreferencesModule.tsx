import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { hudApi, type UserPreferenceItem } from "@/api/client";
import { StatusPill } from "@/components/cockpit/StatusPill";
import { extractErrorMessage, ModuleShell } from "@/components/modules/ModuleShell";
import { useAuth } from "@/context/AuthContext";
import { usePersona } from "@/context/PersonaThemeContext";

export const VisaoPreferencesModule: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();
  const [preferences, setPreferences] = useState<UserPreferenceItem[]>([]);
  const [newPrefKey, setNewPrefKey] = useState("");
  const [newPrefCategory, setNewPrefCategory] = useState("OPERACIONAL");
  const [newPrefValue, setNewPrefValue] = useState("");
  const [newPrefSensitive, setNewPrefSensitive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPreferences(await hudApi.listPreferences());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar preferências."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ModuleShell
      title="Aprendizado Contínuo (`user_preferences`)"
      subtitle="Lições aprendidas e diretrizes explícitas injetadas no contexto isolado."
      eyebrow="V.I.S.Ã.O. // PREFERÊNCIAS & REFORÇO"
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
      badge={<StatusPill label={`${preferences.length} regra(s)`} tone="amber" />}
    >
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
            await load();
          } catch (err) {
            handleApiError(err);
            setError(extractErrorMessage(err, "Erro ao salvar preferência."));
          }
        }}
        className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            placeholder="ex: horario_foco"
            value={newPrefKey}
            onChange={(e) => setNewPrefKey(e.target.value)}
            className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
          />
          <input
            type="text"
            placeholder="ESTILO | OPERACIONAL"
            value={newPrefCategory}
            onChange={(e) => setNewPrefCategory(e.target.value)}
            className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
          />
        </div>
        <input
          type="text"
          placeholder="Prefere alertas de prazo pela manhã e respostas diretas"
          value={newPrefValue}
          onChange={(e) => setNewPrefValue(e.target.value)}
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
            <input
              type="checkbox"
              checked={newPrefSensitive}
              onChange={(e) => setNewPrefSensitive(e.target.checked)}
              className="accent-[var(--success)]"
            />
            <span>Sensível (somente local)</span>
          </label>
          <button
            type="submit"
            className={`font-hud inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs font-semibold ${theme.buttonBg}`}
          >
            <Plus className="h-3.5 w-3.5" />
            Salvar Preferência
          </button>
        </div>
      </form>

      <ul className="space-y-2">
        {preferences.map((pref) => (
          <li
            key={pref.id}
            className="flow-card flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-3 text-xs"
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
              <p className={pref.active ? "text-[var(--foreground)]" : "line-through text-[var(--muted-foreground)]"}>
                {pref.prefValue}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await hudApi.togglePreference(pref.id, !pref.active);
                  await load();
                }}
                className="font-hud rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-[10px] font-semibold"
              >
                {pref.active ? "Ativa" : "Inativa"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await hudApi.deletePreference(pref.id);
                  await load();
                }}
                aria-label={`Excluir preferencia ${pref.prefKey}`}
                className="rounded-lg border border-[var(--error)]/35 p-1 text-[var(--error)] hover:bg-[var(--error)]/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </ModuleShell>
  );
};
