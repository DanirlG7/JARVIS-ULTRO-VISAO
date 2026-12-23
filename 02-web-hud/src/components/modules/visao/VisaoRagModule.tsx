import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { hudApi, type RagChunkMatch, type RagStatusSnapshot } from "@/api/client";
import { extractErrorMessage, ModuleShell } from "@/components/modules/ModuleShell";
import { useAuth } from "@/context/AuthContext";

export const VisaoRagModule: React.FC<{ onClose: () => void }> = ({ onClose }) => {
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
