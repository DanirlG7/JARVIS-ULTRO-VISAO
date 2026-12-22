import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowUp,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  hudApi,
  type ObsidianVaultInfo,
  type WorkerFileEntry,
  type WorkerFileReadResult,
  type WorkerTaskView,
} from "@/api/client";
import { StatusPill } from "@/components/cockpit/StatusPill";
import { extractErrorMessage, formatBytes, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import { useAuth } from "@/context/AuthContext";
import { usePersona } from "@/context/PersonaThemeContext";

interface JarvisFilesModuleProps {
  onClose: () => void;
}

const DEFAULT_PATH = "C:\\JARVIS-ULTRO-VISAO";

function parentPathOf(rawPath: string): string | null {
  const normalized = rawPath.replace(/[\\/]+$/, "");
  const sepIdx = Math.max(normalized.lastIndexOf("\\"), normalized.lastIndexOf("/"));
  if (sepIdx <= 2) return null;
  return normalized.slice(0, sepIdx);
}

export const JarvisFilesModule: React.FC<JarvisFilesModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("jarvis:files");
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [pathInput, setPathInput] = useState(DEFAULT_PATH);
  const [currentPath, setCurrentPath] = useState(DEFAULT_PATH);
  const [entries, setEntries] = useState<WorkerFileEntry[]>([]);
  const [vaults, setVaults] = useState<ObsidianVaultInfo[]>([]);
  const [tasks, setTasks] = useState<WorkerTaskView[]>([]);
  const [preview, setPreview] = useState<WorkerFileReadResult | null>(null);
  const [confirmRealClean, setConfirmRealClean] = useState(false);

  const [loading, setLoading] = useState(false);
  const [submittingTask, setSubmittingTask] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadDirectory = useCallback(
    async (targetPath: string) => {
      const cleaned = targetPath.trim();
      if (!cleaned) return;
      setLoading(true);
      setError(null);
      try {
        const res = await hudApi.listWorkerFiles(cleaned, 80);
        setCurrentPath(res.path);
        setPathInput(res.path);
        setEntries(res.entries);
      } catch (err) {
        handleApiError(err);
        setError(extractErrorMessage(err, "Falha ao listar diretório no worker local."));
      } finally {
        setLoading(false);
      }
    },
    [handleApiError]
  );

  const loadTasksAndRoots = useCallback(async (): Promise<string> => {
    try {
      const [taskList, obs] = await Promise.all([
        hudApi.listWorkerTasks().catch(() => []),
        hudApi.getObsidianStatus().catch(() => null),
      ]);
      setTasks(taskList.filter((t) => t.taskType === "FILE_JANITOR").slice(0, 6));
      if (obs?.vaults?.length) {
        setVaults(obs.vaults);
        return obs.vaults[0].path;
      }
      if (obs?.writeRoot) {
        return obs.writeRoot;
      }
    } catch {
      // descoberta best-effort
    }
    return DEFAULT_PATH;
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      const initialPath = await loadTasksAndRoots();
      if (!active) return;
      await loadDirectory(initialPath);
    })();
    return () => {
      active = false;
    };
  }, [loadDirectory, loadTasksAndRoots]);

  async function handleReadFile(filePath: string) {
    setError(null);
    try {
      const file = await hudApi.readWorkerFile(filePath, 24_576);
      setPreview(file);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Não foi possível ler este arquivo no worker."));
    }
  }

  async function handleOpenExplorer(action: "OPEN_ALLOWED_DIR" | "OPEN_ALLOWED_FILE", target: string) {
    setError(null);
    try {
      const res = await hudApi.runWorkerShortcut(action, target);
      setNotice(`${res.detail}: ${res.target}`);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao abrir caminho no Windows."));
    }
  }

  async function handleRunJanitor(dryRun: boolean) {
    const targetDir = currentPath.trim() || pathInput.trim();
    if (!targetDir) {
      setError("Informe uma pasta válida dentro de WORKER_ALLOWED_ROOTS.");
      return;
    }
    setSubmittingTask(true);
    setError(null);
    setNotice(null);
    try {
      const task = await hudApi.enqueueWorkerTask("FILE_JANITOR", {
        target_dir: targetDir,
        dry_run: dryRun,
      });
      setConfirmRealClean(false);
      setNotice(
        `${dryRun ? "Simulação FILE_JANITOR (dry_run=true)" : "Quarentena real FILE_JANITOR"} enfileirada (#${task.id} · ${task.status}).`
      );
      await loadTasksAndRoots();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao enfileirar tarefa FILE_JANITOR."));
    } finally {
      setSubmittingTask(false);
    }
  }

  const parentDir = parentPathOf(currentPath);
  const dirCount = entries.filter((e) => e.isDir).length;
  const fileCount = entries.length - dirCount;

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      eyebrow="ORGANIZADOR LOCAL // WORKER_ALLOWED_ROOTS"
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => {
        void loadDirectory(currentPath);
        void loadTasksAndRoots();
      }}
      onClose={onClose}
      badge={<StatusPill label="WORKER_ALLOWED_ROOTS" tone="emerald" pulse />}
    >
      {/* KPI Strip no padrão Cockpit / Organizador */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Pastas Visíveis
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold text-[var(--primary)]">{dirCount}</div>
        </div>
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Arquivos
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold text-[var(--foreground)]">{fileCount}</div>
        </div>
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Raízes Descobertas
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold text-[var(--success)]">{vaults.length}</div>
        </div>
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
            Faxinas Recentes
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold text-[var(--warning)]">{tasks.length}</div>
        </div>
      </div>

      {/* Barra de caminho + atalhos de raízes */}
      <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
          <h3 className="hud-card-title flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-[var(--primary)]" />
            Explorador Autorizado &amp; Faxina `FILE_JANITOR`
          </h3>
          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--success)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Trava ADR-019 (dry_run padrão)
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void loadDirectory(pathInput);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          {parentDir && (
            <button
              type="button"
              onClick={() => void loadDirectory(parentDir)}
              title="Voltar um nível"
              className="font-hud inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              Acima
            </button>
          )}
          <input
            type="text"
            value={pathInput}
            onChange={(e) => setPathInput(e.target.value)}
            placeholder="Caminho absoluto permitido (ex: C:\JARVIS-ULTRO-VISAO\04-knowledge-base)"
            className={`min-w-[220px] flex-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          />
          <button
            type="submit"
            disabled={loading}
            className={`font-hud h-8 rounded-xl px-3.5 text-xs font-bold transition disabled:opacity-50 ${theme.buttonBg}`}
          >
            Abrir pasta
          </button>
          <button
            type="button"
            onClick={() => void handleOpenExplorer("OPEN_ALLOWED_DIR", currentPath)}
            title="Abrir pasta atual no Windows Explorer"
            className="font-hud inline-flex h-8 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Explorer
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--content)] px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-hud text-[10.5px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Raízes permitidas:
            </span>
            {vaults.length === 0 ? (
              <button
                type="button"
                onClick={() => void loadDirectory(DEFAULT_PATH)}
                className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono text-[11px] text-[var(--foreground)]"
              >
                Pasta padrão
              </button>
            ) : (
              vaults.map((v) => (
                <button
                  key={v.path}
                  type="button"
                  onClick={() => void loadDirectory(v.path)}
                  className={`rounded-lg border px-2 py-0.5 font-mono text-[11px] transition ${
                    currentPath.toLowerCase().startsWith(v.path.toLowerCase())
                      ? "border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]"
                      : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {v.name} ({v.noteCount})
                </button>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={submittingTask}
              onClick={() => void handleRunJanitor(true)}
              className="font-hud inline-flex items-center gap-1 rounded-xl border border-[var(--primary)]/50 bg-[var(--primary)]/15 px-3 py-1 text-[11px] font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/25 disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              Simular faxina (dry_run)
            </button>

            {confirmRealClean ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={submittingTask}
                  onClick={() => void handleRunJanitor(false)}
                  className="font-hud inline-flex items-center gap-1 rounded-xl bg-[var(--error)] px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  <Play className="h-3 w-3" />
                  Confirmar quarentena real
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRealClean(false)}
                  className="font-hud rounded-xl border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-[11px] text-[var(--muted-foreground)]"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={submittingTask}
                onClick={() => setConfirmRealClean(true)}
                className="font-hud rounded-xl border border-[var(--warning)]/45 bg-[var(--warning)]/12 px-3 py-1 text-[11px] font-semibold text-[var(--warning)] hover:bg-[var(--warning)]/20"
              >
                Mover duplicados p/ quarentena
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Grade: lista de arquivos + painel direito (preview ou histórico FILE_JANITOR) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] lg:col-span-7">
          <div className="border-b border-[var(--card-border)] px-3.5 py-2 font-mono text-[11px] text-[var(--muted-foreground)]">
            {currentPath} · {entries.length} item(ns)
          </div>
          <div className="max-h-60 divide-y divide-[var(--card-border)] overflow-y-auto">
            {entries.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[var(--muted-foreground)]">
                {loading ? "Lendo diretório no worker..." : "Nenhum item visível ou pasta fora da allowlist."}
              </p>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.path}
                  className="flow-card flex items-center justify-between gap-2 px-3.5 py-2"
                >
                  <button
                    type="button"
                    onClick={() =>
                      entry.isDir ? void loadDirectory(entry.path) : void handleReadFile(entry.path)
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {entry.isDir ? (
                      <Folder className="h-4 w-4 shrink-0 text-[var(--primary)]" />
                    ) : (
                      <FileText className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
                    )}
                    <span className="truncate font-mono text-xs text-[var(--foreground)]">{entry.name}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[var(--muted-foreground)]">
                    {!entry.isDir && <span>{formatBytes(entry.sizeBytes)}</span>}
                    {!entry.isDir && (
                      <button
                        type="button"
                        onClick={() => void handleReadFile(entry.path)}
                        title="Visualizar arquivo"
                        className="rounded-lg border border-[var(--border)] bg-[var(--content)] p-1 hover:border-[var(--primary)] hover:text-[var(--foreground)]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 lg:col-span-5">
          {preview ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
                <span className="truncate font-mono text-xs font-bold text-[var(--primary)]">{preview.name}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleOpenExplorer("OPEN_ALLOWED_FILE", preview.path)}
                    className="font-hud rounded-lg border border-[var(--border)] bg-[var(--content)] px-2 py-0.5 text-[10px] font-semibold"
                  >
                    Abrir app
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="font-hud rounded-lg border border-[var(--border)] bg-[var(--content)] px-2 py-0.5 text-[10px]"
                  >
                    Fechar
                  </button>
                </div>
              </div>
              <pre className="max-h-52 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3 font-mono text-[11px] leading-relaxed text-[var(--foreground)]">
                {preview.content || "(Arquivo vazio)"}
              </pre>
            </>
          ) : (
            <>
              <h3 className="hud-card-title">Últimas tarefas `FILE_JANITOR`</h3>
              {tasks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-4 text-xs text-[var(--muted-foreground)]">
                  Nenhuma faxina registrada ainda. Use &ldquo;Simular faxina (dry_run)&rdquo; para inspecionar duplicados sem mover arquivos.
                </p>
              ) : (
                <ul className="max-h-52 space-y-2 overflow-y-auto">
                  {tasks.map((t) => (
                    <li
                      key={t.id}
                      className="flow-card rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-2.5 font-mono text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[var(--foreground)]">#{t.id} · FILE_JANITOR</span>
                        <StatusPill
                          label={t.payload?.dry_run === false ? `${t.status} (real)` : `${t.status} (dry_run)`}
                          tone={t.status === "DONE" ? "emerald" : t.status === "FAILED" ? "red" : "amber"}
                        />
                      </div>
                      {t.result && (
                        <div className="mt-1 truncate text-[10px] text-[var(--muted-foreground)]">
                          {JSON.stringify(t.result)}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </ModuleShell>
  );
};
