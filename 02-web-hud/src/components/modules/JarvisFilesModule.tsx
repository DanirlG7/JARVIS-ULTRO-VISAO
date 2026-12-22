import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowUp,
  ExternalLink,
  Eye,
  FileText,
  Folder,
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
import { extractErrorMessage, formatBytes, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import { useAuth } from "@/context/AuthContext";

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
      // descoberta de raízes é best-effort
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

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      icon={meta.icon}
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => {
        void loadDirectory(currentPath);
        void loadTasksAndRoots();
      }}
      onClose={onClose}
      badge={
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
          <ShieldCheck className="h-3 w-3" />
          WORKER_ALLOWED_ROOTS
        </span>
      }
    >
      {/* Barra de caminho + atalhos de raízes */}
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
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs text-neutral-300 hover:bg-white/10 hover:text-white"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            Acima
          </button>
        )}
        <input
          type="text"
          value={pathInput}
          onChange={(e) => setPathInput(e.target.value)}
          placeholder="Caminho absoluto permitido (ex: C:\JARVIS-ULTRO-VISAO)"
          className="min-w-[220px] flex-1 rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 font-mono text-xs text-neutral-100 placeholder-neutral-500 focus:border-cyan-400/50 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-8 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
        >
          Abrir pasta
        </button>
        <button
          type="button"
          onClick={() => void handleOpenExplorer("OPEN_ALLOWED_DIR", currentPath)}
          title="Abrir pasta atual no Windows Explorer"
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-xs text-neutral-300 hover:bg-white/10 hover:text-white"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Explorer
        </button>
      </form>

      {/* Raízes descobertas + botões FILE_JANITOR */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-neutral-400">Raízes permitidas:</span>
          {vaults.length === 0 ? (
            <button
              type="button"
              onClick={() => void loadDirectory(DEFAULT_PATH)}
              className="rounded-md border border-white/10 bg-black/40 px-2 py-0.5 text-[11px] text-neutral-300 hover:text-white"
            >
              Pasta padrão
            </button>
          ) : (
            vaults.map((v) => (
              <button
                key={v.path}
                type="button"
                onClick={() => void loadDirectory(v.path)}
                className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                  currentPath.toLowerCase().startsWith(v.path.toLowerCase())
                    ? "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
                    : "border-white/10 bg-black/40 text-neutral-300 hover:text-white"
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
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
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
                className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-500"
              >
                <Play className="h-3 w-3" />
                Confirmar quarentena real
              </button>
              <button
                type="button"
                onClick={() => setConfirmRealClean(false)}
                className="rounded-lg border border-white/15 px-2 py-1 text-[11px] text-neutral-300"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={submittingTask}
              onClick={() => setConfirmRealClean(true)}
              className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-500/20"
            >
              Mover duplicados p/ quarentena
            </button>
          )}
        </div>
      </div>

      {/* Grade: lista de diretórios/arquivos + preview ou fila recente */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-white/10 bg-black/40 lg:col-span-3">
          <div className="border-b border-white/10 px-3 py-1.5 font-mono text-[11px] text-neutral-400">
            {currentPath} · {entries.length} item(ns)
          </div>
          <div className="max-h-56 divide-y divide-white/5 overflow-y-auto">
            {entries.length === 0 ? (
              <p className="px-3 py-4 text-center text-neutral-500">
                {loading ? "Lendo diretório no worker..." : "Nenhum item visível ou pasta fora da allowlist."}
              </p>
            ) : (
              entries.map((entry) => (
                <div
                  key={entry.path}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-white/[0.04]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      entry.isDir ? void loadDirectory(entry.path) : void handleReadFile(entry.path)
                    }
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {entry.isDir ? (
                      <Folder className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                    )}
                    <span className="truncate text-neutral-100">{entry.name}</span>
                  </button>
                  <div className="flex shrink-0 items-center gap-2 text-[11px] text-neutral-400">
                    {!entry.isDir && <span className="font-mono">{formatBytes(entry.sizeBytes)}</span>}
                    {!entry.isDir && (
                      <button
                        type="button"
                        onClick={() => void handleReadFile(entry.path)}
                        title="Visualizar arquivo"
                        className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white"
                      >
                        <Eye className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/40 p-3 lg:col-span-2">
          {preview ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                <span className="truncate font-mono text-[11px] font-medium text-cyan-200">{preview.name}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleOpenExplorer("OPEN_ALLOWED_FILE", preview.path)}
                    className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-neutral-300 hover:text-white"
                  >
                    Abrir app
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-neutral-400 hover:text-white"
                  >
                    Fechar
                  </button>
                </div>
              </div>
              <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-neutral-300">
                {preview.content || "(Arquivo vazio)"}
              </pre>
            </>
          ) : (
            <>
              <div className="font-medium text-neutral-200">Últimas tarefas FILE_JANITOR</div>
              {tasks.length === 0 ? (
                <p className="text-[11px] text-neutral-500">
                  Nenhuma faxina registrada ainda. Use &ldquo;Simular faxina (dry_run)&rdquo; para inspecionar duplicados sem mover arquivos.
                </p>
              ) : (
                <ul className="max-h-44 space-y-1.5 overflow-y-auto">
                  {tasks.map((t) => (
                    <li
                      key={t.id}
                      className="rounded-lg border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-neutral-200">#{t.id} · {t.status}</span>
                        <span className="text-[10px] text-neutral-400">
                          {t.payload?.dry_run === false ? "real" : "dry_run"}
                        </span>
                      </div>
                      {t.result && (
                        <div className="mt-0.5 truncate text-[10px] text-neutral-400">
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
