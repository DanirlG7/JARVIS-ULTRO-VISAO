import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, HardDrive, Mail, Play, Plus, Trash2 } from "lucide-react";
import {
  type BackupHistoryItem,
  type BriefingView,
  type DailyRoutine,
  type GmailStatusSnapshot,
  hudApi,
  type InboxItem,
  type RadarSnapshot,
  type RoutinePriority,
  type RoutineScheduleType,
} from "@/api/client";
import { StatusPill } from "@/components/cockpit/StatusPill";
import { extractErrorMessage, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import { useAuth } from "@/context/AuthContext";
import { usePersona } from "@/context/PersonaThemeContext";

interface OpsModuleProps {
  onClose: () => void;
}

export const JarvisRadarModule: React.FC<OpsModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("jarvis:radar");
  const { handleApiError } = useAuth();
  const [radar, setRadar] = useState<RadarSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRadar(await hudApi.getRadar());
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao carregar Radar de Urgências."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ModuleShell
      title={meta.title}
      subtitle={meta.subtitle}
      eyebrow="RADAR AUTOMÁTICO DE URGÊNCIAS"
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
      badge={
        radar && (
          <StatusPill
            label={radar.criticalCount > 0 ? `${radar.criticalCount} CRÍTICO` : "OPERAÇÃO NORMAL"}
            tone={radar.criticalCount > 0 ? "red" : "emerald"}
            pulse={radar.criticalCount > 0}
          />
        )
      }
    >
      {radar && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
                Críticos
              </div>
              <div
                className={`font-display mt-1.5 text-2xl font-extrabold ${
                  radar.criticalCount > 0 ? "text-[var(--error)]" : "text-[var(--success)]"
                }`}
              >
                {radar.criticalCount}
              </div>
            </div>
            <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
                Alta Prioridade
              </div>
              <div className="font-display mt-1.5 text-2xl font-extrabold text-[var(--warning)]">
                {radar.highCount}
              </div>
            </div>
            <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
                Avisos
              </div>
              <div className="font-display mt-1.5 text-2xl font-extrabold">{radar.warningCount}</div>
            </div>
            <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="font-hud text-[10.5px] font-bold uppercase tracking-[0.09em] text-[var(--muted-foreground)]">
                PC Local
              </div>
              <div
                className={`font-display mt-1.5 text-2xl font-extrabold ${
                  radar.pcOnline ? "text-[var(--success)]" : "text-[var(--warning)]"
                }`}
              >
                {radar.pcOnline ? radar.pcState : "OFFLINE"}
              </div>
            </div>
          </div>

          {radar.alerts.length === 0 ? (
            <div className="flex items-center gap-2 rounded-2xl border border-[var(--success)]/35 bg-[var(--card)] p-4 text-xs text-[var(--success)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Nenhuma urgência ativa no radar neste momento.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {radar.alerts.map((alert) => (
                <article
                  key={alert.id}
                  className={`flow-card rounded-2xl border border-[var(--border)] border-l-4 bg-[var(--card)] p-4 ${
                    alert.severity === "CRITICAL"
                      ? "border-l-[var(--error)]"
                      : alert.severity === "HIGH"
                      ? "border-l-[var(--warning)]"
                      : "border-l-[var(--primary)]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusPill label={alert.category} tone="neutral" />
                    <StatusPill
                      label={alert.severity}
                      tone={alert.severity === "CRITICAL" ? "red" : alert.severity === "HIGH" ? "amber" : "cyan"}
                    />
                  </div>
                  <h3 className="mt-2 font-semibold text-[var(--foreground)]">{alert.title}</h3>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">{alert.summary}</p>
                  {alert.dueAt && (
                    <div className="mt-2 font-mono text-[10px] text-[var(--warning)]">Prazo: {alert.dueAt}</div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </ModuleShell>
  );
};

export const JarvisBriefingsModule: React.FC<OpsModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("jarvis:briefings");
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [briefings, setBriefings] = useState<BriefingView[]>([]);
  const [latest, setLatest] = useState<BriefingView | null>(null);
  const [serverTime, setServerTime] = useState("");
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [todayRoutines, setTodayRoutines] = useState<DailyRoutine[]>([]);
  const [backups, setBackups] = useState<BackupHistoryItem[]>([]);
  const [gmailStatus, setGmailStatus] = useState<GmailStatusSnapshot | null>(null);

  const [forceRun, setForceRun] = useState(false);
  const [runningType, setRunningType] = useState<"MORNING" | "CLOSING" | null>(null);
  const [category, setCategory] = useState("GERAL");
  const [priority, setPriority] = useState<RoutinePriority>("NORMAL");
  const [summary, setSummary] = useState("");
  const [creatingInbox, setCreatingInbox] = useState(false);
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailNotice, setGmailNotice] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bData, iData, todayResp, backupList, gStatus] = await Promise.all([
        hudApi.getBriefings(),
        hudApi.listInbox(),
        hudApi.listTodayRoutines(),
        hudApi.listBackups(),
        hudApi.getGmailStatus().catch(() => null),
      ]);
      setBriefings(bData.briefings);
      setLatest(bData.latest);
      setServerTime(bData.serverTimeCuiaba);
      setInbox(iData);
      setTodayRoutines(todayResp.routines);
      setBackups(backupList);
      setGmailStatus(gStatus);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar briefings e inbox."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleRun(type: "MORNING" | "CLOSING") {
    setError(null);
    setRunningType(type);
    try {
      await hudApi.runBriefing(type, forceRun);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao gerar briefing."));
    } finally {
      setRunningType(null);
    }
  }

  async function handleAckBriefing(id: number) {
    try {
      await hudApi.ackBriefing(id);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao confirmar leitura."));
    }
  }

  async function handleCreateInbox(e: React.FormEvent) {
    e.preventDefault();
    if (!summary.trim()) return;
    setCreatingInbox(true);
    setError(null);
    try {
      await hudApi.createInboxItem({ category: category.trim() || "GERAL", summary: summary.trim(), priority });
      setSummary("");
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao adicionar item na Inbox."));
    } finally {
      setCreatingInbox(false);
    }
  }

  async function handleAckInbox(id: number) {
    try {
      await hudApi.ackInboxItem(id);
      await loadAll();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao dar ACK."));
    }
  }

  const pendingInboxCount = inbox.filter((i) => !i.acknowledged).length;

  return (
    <ModuleShell
      title="Briefings (06:30 / 22:30 Cuiabá) & Inbox"
      subtitle={`Horário servidor Cuiabá: ${serverTime || meta.subtitle}`}
      eyebrow="ROTINA DIÁRIA // BRIEFINGS & BACKUPS"
      loading={loading}
      error={error}
      notice={gmailNotice}
      onRefresh={() => void loadAll()}
      onClose={onClose}
      headerExtra={
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--muted-foreground)]">
            <input
              type="checkbox"
              checked={forceRun}
              onChange={(e) => setForceRun(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--primary)]"
            />
            <span>force</span>
          </label>
          <button
            type="button"
            onClick={() => void handleRun("MORNING")}
            disabled={runningType !== null}
            className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--primary)]/50 bg-[var(--primary)]/15 px-3 py-1.5 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--primary)]/25 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningType === "MORNING" ? "Gerando..." : "Briefing 06:30"}
          </button>
          <button
            type="button"
            onClick={() => void handleRun("CLOSING")}
            disabled={runningType !== null}
            className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--error)]/50 bg-[var(--error)]/15 px-3 py-1.5 text-xs font-semibold text-[var(--error)] hover:bg-[var(--error)]/25 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            {runningType === "CLOSING" ? "Gerando..." : "Fechamento 22:30"}
          </button>
        </div>
      }
    >
      {/* KPI Strip idêntica à Sprint 6 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Briefings Salvos
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold tabular-nums text-[var(--primary)]">
            {briefings.length}
          </div>
        </div>
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Inbox Pendente
          </div>
          <div
            className={`font-display mt-1 text-2xl font-extrabold tabular-nums ${
              pendingInboxCount > 0 ? "text-[var(--warning)]" : "text-[var(--success)]"
            }`}
          >
            {pendingInboxCount}
          </div>
        </div>
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Rotinas Hoje
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold tabular-nums">{todayRoutines.length}</div>
        </div>
        <div className="tilt-surface rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5">
          <div className="font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Backups (`rclone`)
          </div>
          <div className="font-display mt-1 text-2xl font-extrabold tabular-nums text-[var(--success)]">
            {backups.length}
          </div>
        </div>
      </div>

      {/* Layout 7/5 Briefing + Inbox */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          {latest ? (
            <article className="tilt-surface rounded-2xl border border-[var(--border)] border-t-2 border-t-[var(--primary)] bg-[var(--card)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill
                    label={latest.type === "CLOSING" ? "FECHAMENTO 22:30" : "BRIEFING 06:30"}
                    tone={latest.type === "CLOSING" ? "red" : "cyan"}
                  />
                  {latest.catchUp && <StatusPill label="CATCH-UP / ATRASADO" tone="amber" />}
                  {latest.acknowledged && <StatusPill label="Confirmado" tone="emerald" />}
                </div>
                <span className="font-mono text-xs text-[var(--muted-foreground)]">{latest.briefingDate}</span>
              </div>

              <div className="whitespace-pre-wrap rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3.5 text-sm leading-relaxed text-[var(--foreground)]">
                {latest.summary}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--muted-foreground)]">
                  <Clock className="h-3.5 w-3.5" />
                  {new Date(latest.generatedAt).toLocaleString("pt-BR")}
                </span>
                {!latest.acknowledged && (
                  <button
                    type="button"
                    onClick={() => void handleAckBriefing(latest.id)}
                    className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--success)]/45 bg-[var(--success)]/12 px-3 py-1.5 text-xs font-semibold text-[var(--success)] hover:bg-[var(--success)]/20"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirmar leitura
                  </button>
                )}
              </div>
            </article>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--card)] p-8 text-center text-xs text-[var(--muted-foreground)]">
              Nenhum briefing gerado ainda. Clique em &quot;Briefing 06:30&quot; ou &quot;Fechamento 22:30&quot;.
            </div>
          )}

          {briefings.length > 1 && (
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
              <h3 className="hud-card-title">Histórico Recente ({briefings.length})</h3>
              <div className="space-y-2">
                {briefings.slice(1, 6).map((b) => (
                  <div
                    key={b.id}
                    className="flow-card flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill label={`${b.type} · ${b.briefingDate}`} tone={b.type === "CLOSING" ? "red" : "cyan"} />
                        {b.acknowledged && <StatusPill label="ACK" tone="emerald" />}
                      </div>
                      <p className="line-clamp-2 text-xs text-[var(--foreground)]/90">{b.summary}</p>
                    </div>
                    {!b.acknowledged && (
                      <button
                        type="button"
                        onClick={() => void handleAckBriefing(b.id)}
                        className="font-hud rounded-lg border border-[var(--success)]/45 bg-[var(--success)]/12 px-2.5 py-1 text-[11px] font-semibold text-[var(--success)]"
                      >
                        ACK
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Backups Recentes */}
          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2">
              <h3 className="hud-card-title">Backups Recentes ({backups.length})</h3>
              <HardDrive className="h-4 w-4 text-[var(--success)]" />
            </div>
            {backups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] p-4 text-center text-xs text-[var(--muted-foreground)]">
                Nenhum backup registrado ainda em `backup_history`.
              </p>
            ) : (
              <ul className="space-y-2">
                {backups.slice(0, 5).map((b) => (
                  <li key={b.id} className="flow-card space-y-1 rounded-xl border border-[var(--card-border)] bg-[var(--content)] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-[var(--foreground)]">{b.fileName}</span>
                      <StatusPill label={b.status} tone={b.status === "SUCCESS" ? "emerald" : b.status === "LOCAL_ONLY" ? "amber" : "red"} />
                    </div>
                    <p className="font-mono text-[11px] text-[var(--muted-foreground)]">
                      {b.backupDate} · {b.sizeBytes} bytes · rclone={b.remoteSynced ? "OK" : "NAO"} · restore={b.verifiedRestore ? "OK" : "--"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <form onSubmit={handleCreateInbox} className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <h3 className="hud-card-title">Novo Evento na Inbox</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Categoria
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
                />
              </div>
              <div>
                <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  Prioridade
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as RoutinePriority)}
                  className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
                >
                  <option value="LOW">LOW</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="HIGH">HIGH</option>
                </select>
              </div>
            </div>
            <textarea
              rows={2}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Ex.: Fatura de energia vence amanhã"
              className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
            />
            <button
              type="submit"
              disabled={creatingInbox || !summary.trim()}
              className={`font-hud inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${theme.buttonBg}`}
            >
              <Plus className="h-3.5 w-3.5" />
              {creatingInbox ? "Salvando..." : "Adicionar na Inbox"}
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--card-border)] pb-2.5">
              <h3 className="hud-card-title">Itens da Inbox ({inbox.length})</h3>
              <button
                type="button"
                disabled={gmailBusy}
                onClick={async () => {
                  setGmailBusy(true);
                  setGmailNotice(null);
                  try {
                    const res = await hudApi.runGmailTriage();
                    setGmailNotice(
                      `Gmail triado no Ollama local: ${res.newlyTriagedCount} novo(s), ${res.createdInboxCount} item(ns) na Inbox.`
                    );
                    await loadAll();
                  } catch (err) {
                    handleApiError(err);
                    setError(extractErrorMessage(err, "Erro ao triar Gmail local."));
                  } finally {
                    setGmailBusy(false);
                  }
                }}
                className="font-hud inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-[11px] font-semibold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-50"
              >
                <Mail className="h-3 w-3 text-[var(--primary)]" />
                <span>{gmailBusy ? "Triando..." : "Triar Gmail (Local)"}</span>
              </button>
            </div>

            {gmailStatus && (
              <p className="font-mono text-[10px] text-[var(--muted-foreground)]">
                Gmail read-only: {gmailStatus.configured ? "configurado" : "não configurado"} · total triados: {gmailStatus.totalTriaged}
              </p>
            )}

            {inbox.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--card-border)] bg-[var(--content)] py-5 text-center text-xs text-[var(--muted-foreground)]">
                Inbox vazia.
              </p>
            ) : (
              <ul className="max-h-60 space-y-2 overflow-y-auto">
                {inbox.map((item) => (
                  <li
                    key={item.id}
                    className={`flow-card rounded-xl border border-[var(--card-border)] p-3 ${
                      item.acknowledged ? "bg-[var(--content)]/50 opacity-65" : "bg-[var(--content)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusPill label={item.category} tone="neutral" />
                          <StatusPill
                            label={item.priority}
                            tone={item.priority === "HIGH" ? "red" : item.priority === "LOW" ? "neutral" : "amber"}
                          />
                        </div>
                        <p className="text-xs text-[var(--foreground)]">{item.summary}</p>
                      </div>
                      {!item.acknowledged ? (
                        <button
                          type="button"
                          onClick={() => void handleAckInbox(item.id)}
                          className="font-hud shrink-0 rounded-lg border border-[var(--success)]/45 bg-[var(--success)]/12 px-2.5 py-1 text-[11px] font-semibold text-[var(--success)]"
                        >
                          ACK
                        </button>
                      ) : (
                        <StatusPill label="ACK" tone="emerald" />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </ModuleShell>
  );
};

export const JarvisRoutinesModule: React.FC<OpsModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("jarvis:routines");
  const { handleApiError } = useAuth();
  const { theme } = usePersona();

  const [routines, setRoutines] = useState<DailyRoutine[]>([]);
  const [todayRoutines, setTodayRoutines] = useState<DailyRoutine[]>([]);
  const [gmail, setGmail] = useState<GmailStatusSnapshot | null>(null);

  const [routineTitle, setRoutineTitle] = useState("");
  const [routineCategory, setRoutineCategory] = useState("GERAL");
  const [routineSchedule, setRoutineSchedule] = useState<RoutineScheduleType>("WEEKLY");
  const [routineDays, setRoutineDays] = useState("MON,TUE,WED,THU,FRI");
  const [routineDayOfMonth, setRoutineDayOfMonth] = useState(1);
  const [routineDate, setRoutineDate] = useState("");
  const [routineTime, setRoutineTime] = useState("07:30");
  const [routinePriority, setRoutinePriority] = useState<RoutinePriority>("HIGH");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [allRoutines, todayResp, gmailRes] = await Promise.all([
        hudApi.listRoutines(),
        hudApi.listTodayRoutines(),
        hudApi.getGmailStatus().catch(() => null),
      ]);
      setRoutines(allRoutines);
      setTodayRoutines(todayResp.routines);
      setGmail(gmailRes);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar rotinas e Gmail."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreateRoutine(e: React.FormEvent) {
    e.preventDefault();
    if (!routineTitle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await hudApi.createRoutine({
        title: routineTitle.trim(),
        category: routineCategory.trim() || "GERAL",
        scheduleType: routineSchedule,
        daysOfWeek: routineSchedule === "WEEKLY" ? routineDays.trim() || "MON,TUE,WED,THU,FRI" : null,
        dayOfMonth: routineSchedule === "MONTHLY" ? routineDayOfMonth : null,
        targetDate: routineSchedule === "ONCE" ? routineDate : null,
        targetTime: routineTime.trim() || null,
        priority: routinePriority,
        active: true,
      });
      setRoutineTitle("");
      setNotice("Rotina cadastrada.");
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao criar rotina."));
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleRoutine(routine: DailyRoutine) {
    setBusy(true);
    try {
      await hudApi.updateRoutine(routine.id, {
        title: routine.title,
        category: routine.category,
        scheduleType: routine.scheduleType,
        daysOfWeek: routine.daysOfWeek,
        dayOfMonth: routine.dayOfMonth,
        targetDate: routine.targetDate,
        targetTime: routine.targetTime,
        priority: routine.priority,
        active: !routine.active,
        notes: routine.notes,
      });
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao atualizar rotina."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRoutine(id: number) {
    setBusy(true);
    try {
      await hudApi.deleteRoutine(id);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao remover rotina."));
    } finally {
      setBusy(false);
    }
  }

  async function handleGmailTriage() {
    setBusy(true);
    setError(null);
    try {
      const res = await hudApi.runGmailTriage(10);
      setNotice(
        `Gmail triado no Ollama local: ${res.newlyTriagedCount} novo(s), ${res.createdInboxCount} enviados para Inbox.`
      );
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha na triagem Gmail."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ModuleShell
      title={`Rotina Fixa (Cuiabá) · Hoje: ${todayRoutines.length} | Total: ${routines.length}`}
      subtitle={meta.subtitle}
      eyebrow="AGENDA RECORRENTE // GMAIL LOCAL"
      loading={loading}
      error={error}
      notice={notice}
      onRefresh={() => void load()}
      onClose={onClose}
      headerExtra={
        <button
          type="button"
          disabled={busy || !gmail?.configured}
          onClick={() => void handleGmailTriage()}
          className="font-hud inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--content)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-45"
        >
          <Mail className="h-3.5 w-3.5 text-[var(--primary)]" />
          <span>Triar Gmail ({gmail?.totalTriaged ?? 0})</span>
        </button>
      }
    >
      {/* Form de Rotina Fixa 12 colunas exato da Sprint 6 */}
      <form
        onSubmit={handleCreateRoutine}
        className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 md:grid-cols-12"
      >
        <div className="md:col-span-5">
          <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Compromisso da Rotina
          </label>
          <input
            type="text"
            required
            maxLength={160}
            value={routineTitle}
            onChange={(e) => setRoutineTitle(e.target.value)}
            placeholder="Ex.: Revisar vagas, recibos e prazos"
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Categoria
          </label>
          <input
            type="text"
            required
            maxLength={32}
            value={routineCategory}
            onChange={(e) => setRoutineCategory(e.target.value)}
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Frequência
          </label>
          <select
            value={routineSchedule}
            onChange={(e) => setRoutineSchedule(e.target.value as RoutineScheduleType)}
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          >
            <option value="DAILY">Diária</option>
            <option value="WEEKLY">Semanal</option>
            <option value="MONTHLY">Mensal</option>
            <option value="ONCE">Única</option>
          </select>
        </div>

        <div className="md:col-span-1">
          <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Hora
          </label>
          <input
            type="text"
            maxLength={5}
            value={routineTime}
            onChange={(e) => setRoutineTime(e.target.value)}
            placeholder="07:30"
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            Prioridade
          </label>
          <select
            value={routinePriority}
            onChange={(e) => setRoutinePriority(e.target.value as RoutinePriority)}
            className={`w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2 py-1.5 font-mono text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 ${theme.ring}`}
          >
            <option value="HIGH">HIGH</option>
            <option value="NORMAL">NORMAL</option>
            <option value="LOW">LOW</option>
          </select>
        </div>

        {routineSchedule === "WEEKLY" && (
          <div className="md:col-span-6">
            <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Dias (MON,TUE,WED,THU,FRI,SAT,SUN)
            </label>
            <input
              type="text"
              value={routineDays}
              onChange={(e) => setRoutineDays(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
          </div>
        )}

        {routineSchedule === "MONTHLY" && (
          <div className="md:col-span-3">
            <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Dia do Mês (1-31)
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={routineDayOfMonth}
              onChange={(e) => setRoutineDayOfMonth(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
          </div>
        )}

        {routineSchedule === "ONCE" && (
          <div className="md:col-span-4">
            <label className="mb-1 block font-hud text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              Data (YYYY-MM-DD)
            </label>
            <input
              type="date"
              required
              value={routineDate}
              onChange={(e) => setRoutineDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--content)] px-2.5 py-1.5 font-mono text-xs text-[var(--foreground)]"
            />
          </div>
        )}

        <div className="flex items-end md:col-span-4">
          <button
            type="submit"
            disabled={busy || !routineTitle.trim()}
            className={`font-hud inline-flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${theme.buttonBg}`}
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar na Rotina
          </button>
        </div>
      </form>

      {routines.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--card-border)] bg-[var(--card)] py-6 text-center text-xs text-[var(--muted-foreground)]">
          Nenhuma rotina cadastrada.
        </p>
      ) : (
        <ul className="space-y-2">
          {routines.map((r) => (
            <li
              key={r.id}
              className={`flow-card flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                r.active ? "border-[var(--card-border)] bg-[var(--card)]" : "border-[var(--card-border)]/60 bg-[var(--card)]/50 opacity-60"
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusPill label={r.targetTime || "DIA TODO"} tone="cyan" />
                  <StatusPill label={r.category} tone="neutral" />
                  <StatusPill label={r.scheduleType} tone="amber" />
                  <StatusPill label={r.priority} tone={r.priority === "HIGH" ? "red" : "neutral"} />
                </div>
                <p className="text-xs font-medium text-[var(--foreground)]">{r.title}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleToggleRoutine(r)}
                  className="font-hud rounded-lg border border-[var(--border)] bg-[var(--content)] px-2.5 py-1 text-[11px] font-semibold text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--foreground)]"
                >
                  {r.active ? "Pausar" : "Ativar"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeleteRoutine(r.id)}
                  aria-label={`Remover rotina ${r.title}`}
                  className="rounded-lg border border-[var(--error)]/35 p-1.5 text-[var(--error)] hover:bg-[var(--error)]/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ModuleShell>
  );
};
