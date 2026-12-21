import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  CalendarPlus,
  CheckCircle2,
  Database,
  ExternalLink,
  FilePlus2,
  FolderGit2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  hudApi,
  type ObsidianCombinedSearchResult,
  type ObsidianCombinedStatus,
} from "../api/client";
import { StatusPill } from "../components/StatusPill";
import { useAuth } from "../context/AuthContext";
import { usePersona } from "../context/PersonaThemeContext";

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

export const ObsidianPage: React.FC = () => {
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [status, setStatus] = useState<ObsidianCombinedStatus | null>(null);
  const [loading, setLoading] = useState(false);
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
      const data = await hudApi.getObsidianStatus();
      setStatus(data);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao carregar status do Obsidian.");
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  async function handleOpenInObsidian(targetPath: string) {
    setError(null);
    setNotice(null);
    setBusyAction(`open:${targetPath}`);
    try {
      const res = await hudApi.runWorkerShortcut("OPEN_OBSIDIAN_NOTE", targetPath);
      setNotice(`${res.detail}: ${res.target}`);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao abrir nota no Obsidian.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleReindexAll() {
    setError(null);
    setNotice(null);
    setBusyAction("reindex");
    try {
      const res = await hudApi.reindexObsidianAll();
      setNotice(
        `Indexacao Obsidian (${res.mode}) enfileirada na fila local (#${res.taskId} · ${res.status}). Sera executada no proximo estado IDLE.`
      );
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao enfileirar indexacao dos vaults.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSyncBrain() {
    setError(null);
    setNotice(null);
    setBusyAction("sync-brain");
    try {
      const res = await hudApi.syncObsidianBrain();
      setNotice(
        `Cerebro sincronizado em 05-Jarvis-Memoria/: ${res.preferencesExported} preferencia(s), ${res.compressedMemoriesExported} memoria(s) V.I.S.A.O., ${res.projectReportsExported} relatorio(s).`
      );
      await loadStatus();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao sincronizar memoria com o Obsidian.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setError(null);
    setBusyAction("search");
    try {
      const res = await hudApi.searchObsidian(q, 8, vaultFilter || undefined);
      setSearchResult(res);
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Erro ao buscar nos vaults Obsidian.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDailyAppend(e: React.FormEvent) {
    e.preventDefault();
    if (!dailyContent.trim()) return;
    setError(null);
    setNotice(null);
    setBusyAction("daily");
    try {
      const res = await hudApi.appendObsidianDaily({
        heading: dailyHeading.trim() || "Captura Rápida HUD",
        content: dailyContent.trim(),
        tags: splitCsv(dailyTags),
        source: "hud-manual",
      });
      setDailyContent("");
      setNotice(`Nota diaria atualizada: ${res.relativePath}`);
      await loadStatus();
    } catch (err) {
      handleApiError(err);
      setError(err instanceof Error ? err.message : "Falha ao registrar na Nota Diaria.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleWriteNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteFilename.trim() || !noteContent.trim()) return;
    setError(null);
    setNotice(null);
    setBusyAction("note");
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
      setError(err instanceof Error ? err.message : "Falha ao salvar nota no Obsidian.");
    } finally {
      setBusyAction(null);
    }
  }

  const writeRoot = status?.writeRoot || "";
  const painelPath = writeRoot ? `${writeRoot.replace(/[/\\]+$/, "")}/00-Painel-Cerebro.md` : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div>
          <h2 className="hud-card-title flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--primary)]" />
            Cerebro Conjunto // Obsidian &amp; pgvector
          </h2>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            Leitura multi-vault isolada no Ollama local (ADR-011) + escrita organizada em{" "}
            {writeRoot || "04-knowledge-base"}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {painelPath && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleOpenInObsidian(painelPath)}
              className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--primary)]/50 bg-[var(--primary)]/12 px-3 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/20 disabled:opacity-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Abrir no Obsidian
            </button>
          )}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleSyncBrain()}
            className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--success)]/50 bg-[var(--success)]/12 px-3 py-1.5 text-xs font-semibold text-[var(--success)] hover:bg-[var(--success)]/20 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Sincronizar Memoria
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleReindexAll()}
            className={`font-hud inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${theme.buttonBg}`}
          >
            <Database className="h-3.5 w-3.5" />
            Reindexar Vaults
          </button>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </button>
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

      {/* KPI Strip + Vaults conectados */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Ponte Obsidian Worker
          </div>
          <div
            className={`font-display mt-1.5 text-xl font-extrabold ${
              status?.workerOnline ? "text-[var(--success)]" : "text-[var(--warning)]"
            }`}
          >
            {status?.workerOnline ? status.workerState : status?.workerState || "OFFLINE"}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            {status?.vaults.length ?? 0} vault(s) autorizado(s)
          </p>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Chunks Vetoriais
          </div>
          <div className="font-display mt-1.5 text-2xl font-extrabold text-[var(--primary)] tabular-nums">
            {status?.rag.totalChunks ?? 0}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            {status?.rag.postgresVectorEnabled ? "pgvector HNSW" : "H2/Lexical"}
          </p>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Notas Indexadas
          </div>
          <div className="font-display mt-1.5 text-2xl font-extrabold tabular-nums">
            {status?.rag.distinctFiles ?? 0}
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-[var(--muted-foreground)]">
            {status?.rag.pillars.length ?? 0} pilar(es) ativo(s)
          </p>
        </div>

        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Vault Principal Escrita
          </div>
          <div className="font-mono mt-1.5 truncate text-xs font-bold text-[var(--foreground)]">
            {writeRoot || "Nao configurado"}
          </div>
          <p className="mt-1 font-mono text-[11px] text-[var(--muted-foreground)]">
            Fora do OneDrive · .gitignore ativo
          </p>
        </div>
      </div>

      {status && status.vaults.length > 0 && (
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
            <h3 className="hud-card-title flex items-center gap-2">
              <FolderGit2 className="h-4 w-4 text-[var(--warning)]" />
              Vaults Conectados (`OBSIDIAN_VAULT_PATHS` / `WORKER_ALLOWED_ROOTS`)
            </h3>
            <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
              {status.vaults.length} conectado(s)
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {status.vaults.map((v) => (
              <div
                key={v.path}
                className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-bold text-[var(--foreground)]">
                    {v.name}
                  </span>
                  <div className="flex items-center gap-1">
                    {v.isWriteRoot && <StatusPill label="ESCRITA" tone="emerald" />}
                    <StatusPill label={`${v.noteCount} notas`} tone="cyan" />
                  </div>
                </div>
                <p className="mt-1.5 truncate font-mono text-[10px] text-[var(--muted-foreground)]">
                  {v.path}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Busca Unificada: Disco ao Vivo + Semantico pgvector */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
          <h3 className="hud-card-title">Busca Unificada no Cerebro Conjunto</h3>
          <span className="font-mono text-[11px] text-[var(--muted-foreground)]">
            Notas ao vivo + similaridade vetorial `nomic-embed-text`
          </span>
        </div>

        <form onSubmit={handleSearch} className="flex flex-wrap gap-2">
          <input
            type="text"
            aria-label="Buscar no Obsidian"
            placeholder="Buscar notas, #tags, [[wikilinks]] ou conceitos..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`min-w-[220px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60 focus:outline-none focus:ring-2 ${theme.ring}`}
          />
          {status && status.vaults.length > 1 && (
            <select
              aria-label="Filtrar vault Obsidian"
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
            {busyAction === "search" ? "Buscando..." : "Pesquisar"}
          </button>
        </form>

        {searchResult && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px] text-[var(--muted-foreground)]">
                <span>Notas no Disco ({searchResult.liveMatches.length})</span>
                <span>{searchResult.totalScanned} nota(s) varrida(s)</span>
              </div>
              {searchResult.workerError && (
                <p className="rounded-xl border border-[var(--warning)]/40 bg-[var(--content)] p-2.5 font-mono text-[11px] text-[var(--warning)]">
                  Worker ao vivo indisponivel: {searchResult.workerError}
                </p>
              )}
              {searchResult.liveMatches.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-4 text-xs text-[var(--muted-foreground)]">
                  Nenhuma nota encontrada no disco para essa busca.
                </p>
              ) : (
                <ul className="space-y-2">
                  {searchResult.liveMatches.map((m) => (
                    <li
                      key={m.fullPath}
                      className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--foreground)]">{m.title}</span>
                        <div className="flex items-center gap-1.5">
                          <StatusPill label={m.vault} tone="cyan" />
                          <button
                            type="button"
                            onClick={() => void handleOpenInObsidian(m.fullPath)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--primary)]/40 bg-[var(--card)] px-2 py-0.5 font-mono text-[10px] text-[var(--primary)] hover:bg-[var(--primary)]/15"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Abrir
                          </button>
                        </div>
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-[var(--muted-foreground)]">
                        {m.relativePath}
                        {m.tags.length > 0 ? ` · ${m.tags.map((t) => `#${t}`).join(" ")}` : ""}
                      </p>
                      <p className="mt-1.5 text-[11.5px] text-[var(--foreground)]/90">{m.snippet}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[11px] text-[var(--muted-foreground)]">
                <span>RAG Semantico ({searchResult.semanticMatches.length})</span>
                <span>{searchResult.vectorUsed ? "pgvector HNSW" : "Lexical Fallback"}</span>
              </div>
              {searchResult.semanticMatches.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-4 text-xs text-[var(--muted-foreground)]">
                  Nenhum chunk indexado correspondente. Clique em &quot;Reindexar Vaults&quot; se adicionou notas novas.
                </p>
              ) : (
                <ul className="space-y-2">
                  {searchResult.semanticMatches.map((m) => (
                    <li
                      key={`${m.id}-${m.chunkIndex}`}
                      className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] text-[var(--warning)]">
                        <span className="truncate">
                          [{m.pillar}] {m.filePath}#{m.chunkIndex}
                        </span>
                        <span>sim={m.similarity.toFixed(2)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[11.5px] text-[var(--foreground)]">
                        {m.contentChunk}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Escrita Organizada: Nota Diaria + Nova Nota */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <form
          onSubmit={handleDailyAppend}
          className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--card-border)] pb-2">
            <h3 className="hud-card-title flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-[var(--success)]" />
              Captura na Nota Diaria (`00-Entrada-e-Diario`)
            </h3>
          </div>

          <div>
            <label
              htmlFor="obs-daily-heading"
              className="mb-1 block font-hud text-[10.5px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
            >
              Secao / Titulo do Bloco
            </label>
            <input
              id="obs-daily-heading"
              type="text"
              value={dailyHeading}
              onChange={(e) => setDailyHeading(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs text-[var(--foreground)]"
            />
          </div>

          <div>
            <label
              htmlFor="obs-daily-content"
              className="mb-1 block font-hud text-[10.5px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
            >
              Conteudo Markdown
            </label>
            <textarea
              id="obs-daily-content"
              rows={4}
              placeholder="Ideia, tarefa, insight ou registro de hoje..."
              value={dailyContent}
              onChange={(e) => setDailyContent(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              aria-label="Tags da Nota Diaria"
              placeholder="Tags (virgula)"
              value={dailyTags}
              onChange={(e) => setDailyTags(e.target.value)}
              className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
            <button
              type="submit"
              disabled={busyAction !== null || !dailyContent.trim()}
              className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--success)]/50 bg-[var(--success)]/15 px-4 py-1.5 text-xs font-semibold text-[var(--success)] hover:bg-[var(--success)]/25 disabled:opacity-50"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Adicionar ao Diario
            </button>
          </div>
        </form>

        <form
          onSubmit={handleWriteNote}
          className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
        >
          <div className="flex items-center justify-between border-b border-[var(--card-border)] pb-2">
            <h3 className="hud-card-title flex items-center gap-2">
              <FilePlus2 className="h-4 w-4 text-[var(--primary)]" />
              Criar ou Atualizar Nota no Vault
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              aria-label="Pasta destino no Obsidian"
              value={noteFolder}
              onChange={(e) => setNoteFolder(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)]"
            >
              {VAULT_FOLDERS.map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>

            <input
              type="text"
              aria-label="Nome do arquivo Obsidian"
              placeholder="ex: Plano-Estudos.md"
              value={noteFilename}
              onChange={(e) => setNoteFilename(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
            />

            <select
              aria-label="Modo de gravacao"
              value={noteMode}
              onChange={(e) =>
                setNoteMode(e.target.value as "append" | "create_or_replace" | "upsert_section")
              }
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)]"
            >
              <option value="append">Anexar (append)</option>
              <option value="create_or_replace">Criar / Substituir</option>
              <option value="upsert_section">Atualizar Secao</option>
            </select>
          </div>

          <textarea
            aria-label="Conteudo da nota Obsidian"
            rows={4}
            placeholder="Conteudo em Markdown (pode usar #tags e [[wikilinks]])..."
            value={noteContent}
            onChange={(e) => setNoteContent(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)]/60"
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              aria-label="Tags da nota"
              placeholder="Tags (ex: arquitetura, java)"
              value={noteTags}
              onChange={(e) => setNoteTags(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
            <input
              type="text"
              aria-label="Wikilinks relacionados"
              placeholder="Wikilinks (ex: 00-Painel-Cerebro)"
              value={noteLinks}
              onChange={(e) => setNoteLinks(e.target.value)}
              className="rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busyAction !== null || !noteFilename.trim() || !noteContent.trim()}
              className={`font-hud inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${theme.buttonBg}`}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Gravar Nota
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
