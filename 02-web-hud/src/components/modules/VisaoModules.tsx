import React, { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, RotateCcw, Save, Search, Trash2 } from "lucide-react";
import {
  hudApi,
  type ObsidianCombinedSearchResult,
  type ObsidianCombinedStatus,
  type PersonaProfile,
  type RagSearchResponse,
  type RagStatusSnapshot,
  type UserPreferenceItem,
} from "@/api/client";
import { extractErrorMessage, MetricTile, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import { useAuth } from "@/context/AuthContext";

interface VisaoModuleProps {
  onClose: () => void;
}

export const VisaoObsidianModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("visao:obsidian");
  const { handleApiError } = useAuth();

  const [status, setStatus] = useState<ObsidianCombinedStatus | null>(null);
  const [query, setQuery] = useState("");
  const [searchRes, setSearchRes] = useState<ObsidianCombinedSearchResult | null>(null);
  const [dailyNoteText, setDailyNoteText] = useState("");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatus(await hudApi.getObsidianStatus());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao consultar vaults do Obsidian."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setSearchRes(await hudApi.searchObsidian(query.trim(), 8));
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha na busca híbrida do Obsidian."));
    } finally {
      setBusy(false);
    }
  }

  async function handleAppendDaily(e: React.FormEvent) {
    e.preventDefault();
    if (!dailyNoteText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await hudApi.appendObsidianDaily({
        heading: "Captura HUD · V.I.S.Ã.O.",
        content: dailyNoteText.trim(),
        source: "hud-visao",
      });
      setDailyNoteText("");
      setNotice(`Salvo na Nota Diária: ${res.relativePath}`);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao gravar na Nota Diária."));
    } finally {
      setBusy(false);
    }
  }

  async function handleSyncAction(kind: "reindex" | "brain") {
    setBusy(true);
    setError(null);
    try {
      if (kind === "reindex") {
        const res = await hudApi.reindexObsidianAll();
        setNotice(`Reindexação ALL_VAULTS enfileirada (#${res.taskId} · ${res.status}).`);
      } else {
        const res = await hudApi.syncObsidianBrain();
        setNotice(
          `Sync Cérebro OK: ${res.preferencesExported} prefs, ${res.compressedMemoriesExported} memórias, ${res.projectReportsExported} relatórios.`
        );
      }
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao sincronizar Obsidian."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      {status && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className={status.workerOnline ? "text-emerald-300" : "text-amber-300"}>
              Worker: {status.workerOnline ? status.workerState : "OFFLINE"}
            </span>
            {status.vaults.map((v) => (
              <span key={v.path} className="rounded bg-black/40 px-2 py-0.5 text-neutral-300">
                {v.name}: {v.noteCount} notas
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncAction("reindex")}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-200 disabled:opacity-50"
            >
              <RefreshCw className="h-3 w-3" />
              Reindexar Vaults
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncAction("brain")}
              className="rounded-lg border border-white/15 bg-black/40 px-2.5 py-1 text-[11px] text-neutral-200 disabled:opacity-50"
            >
              Sync Cérebro
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar notas nos vaults..."
            className="flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={busy || !query.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-200 disabled:opacity-50"
          >
            <Search className="h-3.5 w-3.5" />
            Buscar
          </button>
        </form>

        <form onSubmit={handleAppendDaily} className="flex gap-2">
          <input
            type="text"
            value={dailyNoteText}
            onChange={(e) => setDailyNoteText(e.target.value)}
            placeholder="Anotação rápida na Nota Diária..."
            className="flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={busy || !dailyNoteText.trim()}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs text-neutral-200 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Anotar
          </button>
        </form>
      </div>

      {searchRes && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-neutral-400">
            {searchRes.liveMatches.length} nota(s) ao vivo · {searchRes.semanticMatches.length} chunk(s) semânticos
          </div>
          {searchRes.liveMatches.slice(0, 5).map((m) => (
            <div key={m.fullPath} className="rounded-xl border border-white/10 bg-black/40 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-amber-200">{m.title}</span>
                <span className="font-mono text-[10px] text-neutral-400">{m.vault}</span>
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] text-neutral-300">{m.snippet}</p>
            </div>
          ))}
        </div>
      )}
    </ModuleShell>
  );
};

export const VisaoRagModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("visao:rag");
  const { handleApiError } = useAuth();

  const [status, setStatus] = useState<RagStatusSnapshot | null>(null);
  const [query, setQuery] = useState("");
  const [res, setRes] = useState<RagSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatus(await hudApi.getRagStatus());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao consultar status do índice RAG."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    try {
      setRes(await hudApi.searchRag(query.trim(), 6));
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha na consulta RAG."));
    } finally {
      setBusy(false);
    }
  }

  async function handleReindex() {
    setBusy(true);
    setError(null);
    try {
      const idx = await hudApi.reindexRag();
      setNotice(
        `Indexação (${idx.mode}): ${idx.scannedFiles} arquivos, ${idx.indexedChunks} novos chunks, ${idx.skippedUnchangedChunks} inalterados.`
      );
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao reindexar RAG."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      {status && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <MetricTile label="Chunks indexados" value={String(status.totalChunks)} />
          <MetricTile label="Arquivos distintos" value={String(status.distinctFiles)} />
          <MetricTile
            label="pgvector"
            value={status.postgresVectorEnabled ? "ATIVO" : "FALLBACK"}
            tone={status.postgresVectorEnabled ? "good" : "warn"}
          />
          <div className="flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] p-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReindex()}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-200 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
              Reindexar KB
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Consultar conhecimento indexado no RAG..."
          className="flex-1 rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-xs text-white"
        />
        <button
          type="submit"
          disabled={busy || !query.trim()}
          className="inline-flex items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-200 disabled:opacity-50"
        >
          <Search className="h-3.5 w-3.5" />
          Consultar
        </button>
      </form>

      {res && (
        <div className="space-y-1.5">
          {res.matches.length === 0 ? (
            <p className="text-[11px] text-neutral-400">Nenhum fragmento correspondente encontrado.</p>
          ) : (
            res.matches.map((m) => (
              <div key={m.id} className="rounded-xl border border-white/10 bg-black/40 p-2.5">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-mono text-amber-200">
                    [{m.pillar}] {m.filePath} #{m.chunkIndex}
                  </span>
                  <span className="font-mono text-neutral-400">{(m.similarity * 100).toFixed(0)}%</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-neutral-200">
                  {m.contentChunk}
                </p>
              </div>
            ))
          )}
        </div>
      )}
    </ModuleShell>
  );
};

export const VisaoPreferencesModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("visao:preferences");
  const { handleApiError } = useAuth();

  const [prefs, setPrefs] = useState<UserPreferenceItem[]>([]);
  const [prefKey, setPrefKey] = useState("");
  const [prefValue, setPrefValue] = useState("");
  const [category, setCategory] = useState("ESTILO");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setPrefs(await hudApi.listPreferences());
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

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!prefKey.trim() || !prefValue.trim()) return;
    setBusy(true);
    try {
      await hudApi.savePreference({
        prefKey: prefKey.trim(),
        category,
        prefValue: prefValue.trim(),
        source: "MANUAL",
        active: true,
      });
      setPrefKey("");
      setPrefValue("");
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao salvar preferência."));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggle(item: UserPreferenceItem) {
    setBusy(true);
    try {
      await hudApi.togglePreference(item.id, !item.active);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao alternar preferência."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number) {
    setBusy(true);
    try {
      await hudApi.deletePreference(id);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao remover preferência."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      <form onSubmit={handleAdd} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <input
          type="text"
          value={prefKey}
          onChange={(e) => setPrefKey(e.target.value)}
          placeholder="Chave (ex: idioma_respostas)"
          className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
        />
        <input
          type="text"
          value={prefValue}
          onChange={(e) => setPrefValue(e.target.value)}
          placeholder="Valor / regra aprendida"
          className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white sm:col-span-2"
        />
        <div className="flex gap-1.5">
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-20 rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 text-xs text-white"
          />
          <button
            type="submit"
            disabled={busy || !prefKey.trim() || !prefValue.trim()}
            className="flex-1 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1.5 text-xs text-amber-200 disabled:opacity-50"
          >
            Salvar
          </button>
        </div>
      </form>

      <div className="space-y-1.5">
        {prefs.map((item) => (
          <div
            key={item.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-amber-200">{item.prefKey}</span>
                <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-neutral-300">{item.source}</span>
                <span className="text-[10px] text-neutral-400">conf {(item.confidence * 100).toFixed(0)}%</span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-neutral-200">{item.prefValue}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleToggle(item)}
                className={`rounded-md border px-2 py-0.5 text-[10px] ${
                  item.active
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                    : "border-white/15 text-neutral-400"
                }`}
              >
                {item.active ? "Ativa" : "Inativa"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(item.id)}
                aria-label={`Remover ${item.prefKey}`}
                className="text-neutral-500 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </ModuleShell>
  );
};

export const VisaoProfilesModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("visao:profiles");
  const { handleApiError } = useAuth();

  const [profiles, setProfiles] = useState<PersonaProfile[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [draft, setDraft] = useState<PersonaProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await hudApi.listPersonas();
      setProfiles(list);
      const active = list.find((p) => p.slug === selectedSlug) || list[0] || null;
      if (active) {
        setSelectedSlug(active.slug);
        setDraft(active);
      }
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar perfis das personas."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError, selectedSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  function selectProfile(p: PersonaProfile) {
    setSelectedSlug(p.slug);
    setDraft({ ...p });
    setNotice(null);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await hudApi.updatePersona(draft.slug, {
        displayName: draft.displayName,
        subtitle: draft.subtitle,
        accentTheme: draft.accentTheme,
        systemPrompt: draft.systemPrompt,
        temperature: draft.temperature,
        maxOutputTokens: draft.maxOutputTokens,
        defaultComplexity: draft.defaultComplexity,
        sensitiveByDefault: draft.sensitiveByDefault,
        tone: draft.tone,
        verbosity: draft.verbosity,
        sarcasmLevel: draft.sarcasmLevel,
        addressing: draft.addressing,
        userContext: draft.userContext,
        active: draft.active,
      });
      setDraft(updated);
      setNotice(`Perfil ${updated.displayName} atualizado.`);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao atualizar perfil."));
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      const reset = await hudApi.resetPersona(draft.slug);
      setDraft(reset);
      setNotice(`Perfil ${reset.displayName} restaurado ao padrão.`);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao restaurar perfil."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      <div className="flex flex-wrap gap-1.5">
        {profiles.map((p) => (
          <button
            key={p.slug}
            type="button"
            onClick={() => selectProfile(p)}
            className={`rounded-lg border px-2.5 py-1 text-xs transition ${
              draft?.slug === p.slug
                ? "border-amber-500/45 bg-amber-500/20 text-amber-100"
                : "border-white/10 bg-white/[0.03] text-neutral-300 hover:text-white"
            }`}
          >
            {p.displayName}
          </button>
        ))}
      </div>

      {draft && (
        <form onSubmit={handleSave} className="space-y-2">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={draft.tone}
              onChange={(e) => setDraft({ ...draft, tone: e.target.value })}
              placeholder="Tom"
              className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
            />
            <select
              value={draft.verbosity}
              onChange={(e) => setDraft({ ...draft, verbosity: e.target.value as PersonaProfile["verbosity"] })}
              className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
            >
              <option value="CONCISE">CONCISE</option>
              <option value="BALANCED">BALANCED</option>
              <option value="DETAILED">DETAILED</option>
            </select>
            <input
              type="number"
              step="0.1"
              min="0"
              max="2"
              value={draft.temperature}
              onChange={(e) => setDraft({ ...draft, temperature: Number(e.target.value) })}
              className="rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white"
            />
          </div>

          <textarea
            rows={4}
            value={draft.systemPrompt}
            onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
            className="w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 font-mono text-[11px] leading-relaxed text-neutral-100"
          />

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs text-neutral-300 hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar padrão
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              Salvar perfil
            </button>
          </div>
        </form>
      )}
    </ModuleShell>
  );
};
