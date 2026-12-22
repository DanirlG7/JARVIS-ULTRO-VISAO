import React, { useCallback, useEffect, useState } from "react";
import {
  CalendarPlus,
  Database,
  ExternalLink,
  FilePlus2,
  FolderGit2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  type AccentTheme,
  type ComplexityLevel,
  hudApi,
  type ObsidianCombinedSearchResult,
  type ObsidianCombinedStatus,
  type PersonaProfile,
  type RagChunkMatch,
  type RagStatusSnapshot,
  type SarcasmLevel,
  type UserPreferenceItem,
  type VerbosityLevel,
} from "@/api/client";
import { StatusPill } from "@/components/cockpit/StatusPill";
import { extractErrorMessage, ModuleShell } from "@/components/modules/ModuleShell";
import { useAuth } from "@/context/AuthContext";
import { usePersona } from "@/context/PersonaThemeContext";

interface VisaoModuleProps {
  onClose: () => void;
}

const VAULT_FOLDERS = [
  "00-Entrada-e-Diario",
  "01-arquitetura",
  "02-gestao-pcp",
  "03-marketing",
  "04-financas",
  "05-Jarvis-Memoria",
  "06-Projetos",
];

function splitCsv(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export const VisaoObsidianModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [status, setStatus] = useState<ObsidianCombinedStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [vaultFilter, setVaultFilter] = useState("");
  const [searchResult, setSearchResult] = useState<ObsidianCombinedSearchResult | null>(null);

  const [dailyHeading, setDailyHeading] = useState("Captura Rápida HUD");
  const [dailyContent, setDailyContent] = useState("");
  const [dailyTags, setDailyTags] = useState("diario, jarvis");

  const [noteFolder, setNoteFolder] = useState("06-Projetos");
  const [noteFilename, setNoteFilename] = useState("");
  const [noteMode, setNoteMode] = useState<"append" | "create_or_replace" | "upsert_section">("append");
  const [noteContent, setNoteContent] = useState("");
  const [noteTags, setNoteTags] = useState("projeto");
  const [noteLinks, setNoteLinks] = useState("00-Painel-Cerebro");

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setStatus(await hudApi.getObsidianStatus());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar status do Obsidian."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function handleOpenInObsidian(targetPath: string) {
    setBusyAction(`open:${targetPath}`);
    setError(null);
    try {
      const res = await hudApi.runWorkerShortcut("OPEN_OBSIDIAN_NOTE", targetPath);
      setNotice(`${res.detail}: ${res.target}`);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao abrir nota no Obsidian."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleReindexAll() {
    setBusyAction("reindex");
    setError(null);
    try {
      const res = await hudApi.reindexObsidianAll();
      setNotice(`Indexação Obsidian (${res.mode}) enfileirada (#${res.taskId} · ${res.status}).`);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao enfileirar indexação."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSyncBrain() {
    setBusyAction("sync-brain");
    setError(null);
    try {
      const res = await hudApi.syncObsidianBrain();
      setNotice(
        `Cérebro sincronizado: ${res.preferencesExported} pref(s), ${res.compressedMemoriesExported} memória(s), ${res.projectReportsExported} relatório(s).`
      );
      await loadStatus();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao sincronizar memória."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setBusyAction("search");
    setError(null);
    try {
      setSearchResult(await hudApi.searchObsidian(searchQuery.trim(), 8, vaultFilter || undefined));
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao buscar nos vaults Obsidian."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDailyAppend(e: React.FormEvent) {
    e.preventDefault();
    if (!dailyContent.trim()) return;
    setBusyAction("daily");
    setError(null);
    try {
      const res = await hudApi.appendObsidianDaily({
        heading: dailyHeading.trim() || "Captura Rápida HUD",
        content: dailyContent.trim(),
        tags: splitCsv(dailyTags),
        source: "hud-manual",
      });
      setDailyContent("");
      setNotice(`Nota diária atualizada: ${res.relativePath}`);
      await loadStatus();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao registrar na Nota Diária."));
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWriteNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteFilename.trim() || !noteContent.trim()) return;
    setBusyAction("note");
    setError(null);
    try {
      const res = await hudApi.writeObsidianNote({
        folder: noteFolder,
        filename: noteFilename.trim(),
        title: noteFilename.trim().replace(/\.md$/i, ""),
        content: noteContent.trim(),
        tags: splitCsv(noteTags),
        wikilinks: splitCsv(noteLinks),
        mode: noteMode,
        source: "hud-manual",
      });
      setNoteContent("");
      setNotice(`Nota salva (${res.action}): ${res.relativePath}`);
      await loadStatus();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao salvar nota no Obsidian."));
    } finally {
      setBusyAction(null);
    }
  }

  const writeRoot = status?.writeRoot || "";
  const painelPath = writeRoot ? `${writeRoot.replace(/[/\\]+$/, "")}/00-Painel-Cerebro.md` : "";

  return (
    <ModuleShell
      title="Cérebro Conjunto // Obsidian & pgvector"
      subtitle={`Leitura multi-vault isolada no Ollama local (ADR-011) · escrita em ${writeRoot || "04-knowledge-base"}`}
      eyebrow="V.I.S.Ã.O. // MEMÓRIA OBSIDIAN"
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void loadStatus()}
      onClose={onClose}
      headerExtra={
        <div className="flex flex-wrap items-center gap-1.5">
          {painelPath && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleOpenInObsidian(painelPath)}
              className="font-hud inline-flex items-center gap-1 rounded-xl border border-[var(--primary)]/50 bg-[var(--primary)]/12 px-2.5 py-1.5 text-xs font-semibold text-[var(--primary)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir no Obsidian
            </button>
          )}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleSyncBrain()}
            className="font-hud inline-flex items-center gap-1 rounded-xl border border-[var(--success)]/50 bg-[var(--success)]/12 px-2.5 py-1.5 text-xs font-semibold text-[var(--success)]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Sincronizar Memória
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleReindexAll()}
            className={`font-hud inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold ${theme.buttonBg}`}
          >
            <Database className="h-3.5 w-3.5" />
            Reindexar Vaults
          </button>
        </div>
      }
    >
      {/* KPI Strip idêntica à Sprint 6 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Ponte Obsidian Worker
          </div>
          <div
            className={`font-display mt-1 text-xl font-extrabold ${
              status?.workerOnline ? "text-[var(--success)]" : "text-[var(--warning)]"
            }`}
          >
            {status?.workerOnline ? status.workerState : status?.workerState || "OFFLINE"}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            {status?.vaults.length ?? 0} vault(s) autorizado(s)
          </p>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Chunks Vetoriais
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold tabular-nums text-[var(--primary)]">
            {status?.rag.totalChunks ?? 0}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            {status?.rag.postgresVectorEnabled ? "pgvector HNSW" : "H2/Lexical"}
          </p>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Notas Indexadas
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold tabular-nums">
            {status?.rag.distinctFiles ?? 0}
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--muted-foreground)]">
            {status?.rag.pillars.length ?? 0} pilar(es) ativo(s)
          </p>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Vault Principal Escrita
          </div>
          <div className="mt-1 truncate font-mono text-xs font-bold text-[var(--foreground)]">
            {writeRoot || "Não configurado"}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">Fora do OneDrive · .gitignore ativo</p>
        </div>
      </div>

      {/* Vaults Conectados */}
      {status && status.vaults.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
            <h3 className="hud-card-title flex items-center gap-2">
              <FolderGit2 className="h-4 w-4 text-[var(--warning)]" />
              Vaults Conectados (`OBSIDIAN_VAULT_PATHS` / `WORKER_ALLOWED_ROOTS`)
            </h3>
            <span className="font-mono text-[11px] text-[var(--muted-foreground)]">{status.vaults.length} conectado(s)</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {status.vaults.map((v) => (
              <div key={v.path} className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-bold text-[var(--foreground)]">{v.name}</span>
                  <div className="flex items-center gap-1">
                    {v.isWriteRoot && <StatusPill label="ESCRITA" tone="emerald" />}
                    <StatusPill label={`${v.noteCount} notas`} tone="cyan" />
                  </div>
                </div>
                <p className="mt-1.5 truncate font-mono text-[10px] text-[var(--muted-foreground)]">{v.path}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Busca Unificada */}
      <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
          <h3 className="hud-card-title">Busca Unificada no Cérebro Conjunto</h3>
          <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
            Notas ao vivo + similaridade vetorial `nomic-embed-text`
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar notas, #tags, [[wikilinks]] ou conceitos..."
            className={`min-w-[220px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          />
          {status && status.vaults.length > 1 && (
            <select
              value={vaultFilter}
              onChange={(e) => setVaultFilter(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-2 font-mono text-xs text-[var(--foreground)]"
            >
              <option value="">Todos os vaults</option>
              {status.vaults.map((v) => (
                <option key={v.path} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="submit"
            disabled={busyAction !== null || !searchQuery.trim()}
            className={`font-hud inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition disabled:opacity-50 ${theme.buttonBg}`}
          >
            <Search className="h-3.5 w-3.5" />
            Pesquisar
          </button>
        </form>

        {searchResult && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="font-mono text-[11px] text-[var(--muted-foreground)]">
                Notas no Disco ({searchResult.liveMatches.length})
              </div>
              {searchResult.liveMatches.map((m) => (
                <div key={m.fullPath} className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--foreground)]">{m.title}</span>
                    <button
                      type="button"
                      onClick={() => void handleOpenInObsidian(m.fullPath)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--primary)]/40 bg-[var(--card)] px-2 py-0.5 font-mono text-[10px] text-[var(--primary)]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Abrir
                    </button>
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--foreground)]/90">{m.snippet}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <div className="font-mono text-[11px] text-[var(--muted-foreground)]">
                RAG Semântico ({searchResult.semanticMatches.length})
              </div>
              {searchResult.semanticMatches.map((m) => (
                <div key={`${m.id}-${m.chunkIndex}`} className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 text-xs">
                  <div className="flex justify-between font-mono text-[10px] text-[var(--warning)]">
                    <span>
                      [{m.pillar}] {m.filePath}
                    </span>
                    <span>sim={m.similarity.toFixed(2)}</span>
                  </div>
                  <p className="mt-1 text-[11.5px] text-[var(--foreground)]">{m.contentChunk}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Nota Diária + Nova Nota */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form onSubmit={handleDailyAppend} className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h3 className="hud-card-title flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-[var(--success)]" />
            Captura na Nota Diária (`00-Entrada-e-Diario`)
          </h3>
          <input
            type="text"
            value={dailyHeading}
            onChange={(e) => setDailyHeading(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)]"
          />
          <textarea
            rows={3}
            placeholder="Ideia, tarefa, insight ou registro de hoje..."
            value={dailyContent}
            onChange={(e) => setDailyContent(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)]"
          />
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={dailyTags}
              onChange={(e) => setDailyTags(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
            <button
              type="submit"
              disabled={busyAction !== null || !dailyContent.trim()}
              className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--success)]/50 bg-[var(--success)]/15 px-4 py-1.5 text-xs font-semibold text-[var(--success)]"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Adicionar ao Diário
            </button>
          </div>
        </form>

        <form onSubmit={handleWriteNote} className="space-y-2.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h3 className="hud-card-title flex items-center gap-2">
            <FilePlus2 className="h-4 w-4 text-[var(--primary)]" />
            Criar ou Atualizar Nota no Vault
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              value={noteFolder}
              onChange={(e) => setNoteFolder(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)]"
            >
              {VAULT_FOLDERS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="ex: Plano-Estudos.md"
              value={noteFilename}
              onChange={(e) => setNoteFilename(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
            <select
              value={noteMode}
              onChange={(e) => setNoteMode(e.target.value as typeof noteMode)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)]"
            >
              <option value="append">Anexar (append)</option>
              <option value="create_or_replace">Criar / Substituir</option>
              <option value="upsert_section">Atualizar Seção</option>
            </select>
          </div>
          <textarea
            rows={2}
            placeholder="Conteúdo Markdown (use #tags e [[wikilinks]])..."
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)]"
          />
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Tags"
              value={noteTags}
              onChange={(e) => setNoteTags(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
            <input
              type="text"
              placeholder="Wikilinks"
              value={noteLinks}
              onChange={(e) => setNoteLinks(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
            <button
              type="submit"
              disabled={busyAction !== null || !noteFilename.trim() || !noteContent.trim()}
              className={`font-hud inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold ${theme.buttonBg}`}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Gravar Nota
            </button>
          </div>
        </form>
      </section>
    </ModuleShell>
  );
};

export const VisaoRagModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
  const { handleApiError } = useAuth();
  const [ragStatus, setRagStatus] = useState<RagStatusSnapshot | null>(null);
  const [ragQuery, setRagQuery] = useState("");
  const [ragMatches, setRagMatches] = useState<RagChunkMatch[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRagStatus(await hudApi.getRagStatus());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao consultar base RAG."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ModuleShell
      title="Base RAG `pgvector` (`04-knowledge-base`)"
      subtitle="Consulta semântica local sobre os chunks indexados com fallback lexical."
      eyebrow="V.I.S.Ã.O. // BUSCA SEMÂNTICA RAG"
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void load()}
      onClose={onClose}
      headerExtra={
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const res = await hudApi.reindexRag();
              setNotice(`RAG indexado (${res.mode}): ${res.indexedChunks} novos chunks, ${res.skippedUnchangedChunks} inalterados.`);
              await load();
            } catch (err) {
              handleApiError(err);
              setError(extractErrorMessage(err, "Erro ao indexar RAG."));
            } finally {
              setBusy(false);
            }
          }}
          className="font-hud inline-flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--warning)] hover:text-[var(--warning)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
          Reindexar Base
        </button>
      }
    >
      {ragStatus && (
        <div className="grid grid-cols-3 gap-3">
          <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="font-hud text-[10px] uppercase text-[var(--muted-foreground)]">Chunks</div>
            <div className="font-display mt-1 text-2xl font-bold text-[var(--primary)]">{ragStatus.totalChunks}</div>
          </div>
          <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="font-hud text-[10px] uppercase text-[var(--muted-foreground)]">Arquivos</div>
            <div className="font-display mt-1 text-2xl font-bold text-[var(--foreground)]">{ragStatus.distinctFiles}</div>
          </div>
          <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="font-hud text-[10px] uppercase text-[var(--muted-foreground)]">Backend</div>
            <div className="mt-1 truncate font-mono text-sm font-bold text-[var(--success)]">
              {ragStatus.postgresVectorEnabled ? "pgvector HNSW" : "H2/Fallback"}
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ragQuery.trim()) return;
          setBusy(true);
          try {
            const res = await hudApi.searchRag(ragQuery.trim(), 6);
            setRagMatches(res.matches);
          } catch (err) {
            handleApiError(err);
            setError(extractErrorMessage(err, "Erro ao buscar no RAG."));
          } finally {
            setBusy(false);
          }
        }}
        className="flex gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
      >
        <input
          type="text"
          placeholder="Buscar conhecimento em 04-knowledge-base..."
          value={ragQuery}
          onChange={(e) => setRagQuery(e.target.value)}
          className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] focus:border-[var(--warning)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !ragQuery.trim()}
          className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--warning)]/50 bg-[var(--warning)]/15 px-4 py-2 text-xs font-semibold text-[var(--warning)]"
        >
          <Search className="h-3.5 w-3.5" />
          Buscar
        </button>
      </form>

      {ragMatches.length > 0 && (
        <ul className="space-y-2">
          {ragMatches.map((m) => (
            <li key={`${m.id}-${m.chunkIndex}`} className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--card)] p-3.5 text-xs">
              <div className="flex items-center justify-between font-mono text-[10px] text-[var(--warning)]">
                <span>
                  [{m.pillar}] {m.filePath}#{m.chunkIndex}
                </span>
                <span>sim={m.similarity.toFixed(2)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-[var(--foreground)]">{m.contentChunk}</p>
            </li>
          ))}
        </ul>
      )}
    </ModuleShell>
  );
};

export const VisaoPreferencesModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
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

export const VisaoProfilesModule: React.FC<VisaoModuleProps> = ({ onClose }) => {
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
