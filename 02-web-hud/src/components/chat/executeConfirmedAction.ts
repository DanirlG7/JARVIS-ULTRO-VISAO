import { type ExecutedAction, hudApi } from "@/api/client";

export async function executeConfirmedAction(
  action: ExecutedAction,
  mode: "execute" | "dry_run"
): Promise<ExecutedAction> {
  const data = action.data || {};
  const confirmType = String(data.confirmType || "");

  if (confirmType === "WORKER_SHORTCUT") {
    const res = await hudApi.runWorkerShortcut(
      String(data.action || ""),
      String(data.target || "")
    );
    return {
      ...action,
      status: res.ok ? "OK" : "FAILED",
      detail: `${res.detail} (PC: ${res.state})`,
    };
  }

  if (confirmType === "WORKER_TASK") {
    const taskType = String(data.taskType || "FILE_JANITOR") as
      | "FILE_JANITOR"
      | "CODE_FACTORY"
      | "RAG_INDEX";
    const basePayload =
      data.payload && typeof data.payload === "object"
        ? { ...(data.payload as Record<string, unknown>) }
        : {};
    basePayload.dry_run = mode === "dry_run";
    const task = await hudApi.enqueueWorkerTask(taskType, basePayload);
    const modeLabel = mode === "dry_run" ? "Simulação (dry_run=true)" : "Limpeza real";
    return {
      ...action,
      status: "OK",
      detail: `${modeLabel} enfileirada (#${task.id} · ${task.status}).`,
    };
  }

  if (confirmType === "OBSIDIAN_NOTE") {
    const res = await hudApi.writeObsidianNote({
      folder: String(data.folder || "06-Projetos"),
      filename: String(data.filename || "Nota.md"),
      title: typeof data.title === "string" ? data.title : undefined,
      content: String(data.content || ""),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      wikilinks: Array.isArray(data.wikilinks) ? data.wikilinks.map(String) : [],
      mode: typeof data.mode === "string" ? data.mode : "append",
      sectionHeading: typeof data.sectionHeading === "string" ? data.sectionHeading : undefined,
      source: typeof data.source === "string" ? data.source : "jarvis-chat",
    });
    return {
      ...action,
      status: res.ok ? "OK" : "FAILED",
      detail: `Nota salva no Obsidian (${res.action}): ${res.relativePath}`,
    };
  }

  if (confirmType === "OBSIDIAN_DAILY") {
    const res = await hudApi.appendObsidianDaily({
      heading: String(data.heading || "Captura via Chat"),
      content: String(data.content || ""),
      tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
      source: typeof data.source === "string" ? data.source : "jarvis-chat",
    });
    return {
      ...action,
      status: res.ok ? "OK" : "FAILED",
      detail: `Adicionado à Nota Diária (${res.relativePath})`,
    };
  }

  return action;
}
