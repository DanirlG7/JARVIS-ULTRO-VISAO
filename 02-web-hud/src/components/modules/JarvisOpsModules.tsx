import React, { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Mail, Plus, Send, Trash2 } from "lucide-react";
import {
  type BackupHistoryItem,
  type BriefingsResponse,
  type DailyRoutine,
  type GmailStatusSnapshot,
  hudApi,
  type InboxItem,
  type RadarSnapshot,
  type RoutinePriority,
  type RoutineScheduleType,
} from "@/api/client";
import { extractErrorMessage, formatBytes, MetricTile, ModuleShell } from "@/components/modules/ModuleShell";
import { getModuleMeta } from "@/components/modules/moduleRegistry";
import { useAuth } from "@/context/AuthContext";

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
      icon={meta.icon}
      loading={loading}
      error={error}
      onRefresh={() => void load()}
      onClose={onClose}
    >
      {radar && (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <MetricTile
              label="Críticos"
              value={String(radar.criticalCount)}
              tone={radar.criticalCount > 0 ? "danger" : "good"}
            />
            <MetricTile
              label="Alta prioridade"
              value={String(radar.highCount)}
              tone={radar.highCount > 0 ? "warn" : "default"}
            />
            <MetricTile label="Avisos" value={String(radar.warningCount)} />
            <MetricTile
              label="PC Local"
              value={radar.pcOnline ? radar.pcState : "OFFLINE"}
              tone={radar.pcOnline ? "good" : "warn"}
            />
          </div>

          {radar.alerts.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/15 p-3 text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Nenhuma urgência ativa no radar neste momento.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {radar.alerts.map((alert) => {
                const badgeClass =
                  alert.severity === "CRITICAL"
                    ? "border-red-500/40 bg-red-500/15 text-red-200"
                    : alert.severity === "HIGH"
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
                    : "border-white/15 bg-white/5 text-neutral-300";
                return (
                  <div
                    key={alert.id}
                    className="rounded-xl border border-white/10 bg-black/40 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-white">{alert.title}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded border border-white/10 px-1.5 py-0.5 text-[10px] text-neutral-400">
                          {alert.category}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${badgeClass}`}>
                          {alert.severity}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 text-[11px] text-neutral-300">{alert.summary}</p>
                    {alert.dueAt && (
                      <div className="mt-1 font-mono text-[10px] text-neutral-400">Prazo: {alert.dueAt}</div>
                    )}
                  </div>
                );
              })}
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

  const [tab, setTab] = useState<"briefings" | "inbox" | "backups">("briefings");
  const [briefingsData, setBriefingsData] = useState<BriefingsResponse | null>(null);
  const [inbox, setInbox] = useState<InboxItem[]>([]);
  const [backups, setBackups] = useState<BackupHistoryItem[]>([]);
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState("OPERACIONAL");
  const [priority, setPriority] = useState<RoutinePriority>("NORMAL");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, i, bk] = await Promise.all([
        hudApi.getBriefings(),
        hudApi.listInbox(),
        hudApi.listBackups(),
      ]);
      setBriefingsData(b);
      setInbox(i);
      setBackups(bk);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar briefings, inbox e backups."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRunBriefing(type: "MORNING" | "CLOSING") {
    setBusy(true);
    setError(null);
    try {
      const res = await hudApi.runBriefing(type, true);
      setNotice(`Briefing ${res.type} (${res.briefingDate}) gerado.`);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao gerar briefing."));
    } finally {
      setBusy(false);
    }
  }

  async function handleAckBriefing(id: number) {
    setBusy(true);
    try {
      await hudApi.ackBriefing(id);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao reconhecer briefing."));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateInbox(e: React.FormEvent) {
    e.preventDefault();
    if (!summary.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await hudApi.createInboxItem({ category, summary: summary.trim(), priority });
      setSummary("");
      setNotice("Item adicionado à Inbox.");
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao criar item na Inbox."));
    } finally {
      setBusy(false);
    }
  }

  async function handleAckInbox(id: number) {
    setBusy(true);
    try {
      await hudApi.ackInboxItem(id);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao reconhecer item da Inbox."));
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/40 p-1">
          {(
            [
              ["briefings", `Briefings (${briefingsData?.briefings.length ?? 0})`],
              ["inbox", `Inbox (${inbox.filter((x) => !x.acknowledged).length})`],
              ["backups", `Backups (${backups.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] transition ${
                tab === id ? "bg-cyan-500/20 text-cyan-200" : "text-neutral-400 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRunBriefing("MORNING")}
            className="rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-50"
          >
            Gerar Manhã
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRunBriefing("CLOSING")}
            className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-neutral-200 hover:bg-white/10 disabled:opacity-50"
          >
            Gerar Fechamento
          </button>
        </div>
      </div>

      {tab === "briefings" && (
        <div className="space-y-2">
          {(briefingsData?.briefings ?? []).length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-black/30 p-3 text-neutral-400">
              Nenhum briefing registrado ainda.
            </p>
          ) : (
            briefingsData?.briefings.slice(0, 6).map((b) => (
              <div key={b.id} className="rounded-xl border border-white/10 bg-black/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-white">
                    {b.type} · {b.briefingDate}
                  </span>
                  {!b.acknowledged ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAckBriefing(b.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-500/35 bg-cyan-500/15 px-2 py-0.5 text-[10px] text-cyan-200"
                    >
                      <Check className="h-3 w-3" />
                      Confirmar leitura
                    </button>
                  ) : (
                    <span className="text-[10px] text-emerald-300">Lido</span>
                  )}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed text-neutral-300">{b.summary}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "inbox" && (
        <div className="space-y-2.5">
          <form onSubmit={handleCreateInbox} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Categoria"
              className="w-28 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400/50 focus:outline-none"
            />
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Novo alerta ou pendência para a Inbox..."
              className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400/50 focus:outline-none"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as RoutinePriority)}
              className="rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 text-xs text-white"
            >
              <option value="LOW">LOW</option>
              <option value="NORMAL">NORMAL</option>
              <option value="HIGH">HIGH</option>
            </select>
            <button
              type="submit"
              disabled={busy || !summary.trim()}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-200 disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </button>
          </form>

          <div className="space-y-1.5">
            {inbox.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-neutral-300">
                      {item.category}
                    </span>
                    <span className="text-[10px] text-neutral-400">{item.priority}</span>
                    {item.dueDate && <span className="font-mono text-[10px] text-amber-300">{item.dueDate}</span>}
                  </div>
                  <p className="mt-1 text-neutral-200">{item.summary}</p>
                </div>
                {!item.acknowledged ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAckInbox(item.id)}
                    className="shrink-0 rounded-md border border-white/15 px-2 py-1 text-[10px] text-neutral-300 hover:bg-white/10"
                  >
                    Concluir
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] text-emerald-400">OK</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "backups" && (
        <div className="space-y-1.5">
          {backups.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-black/30 p-3 text-neutral-400">
              Nenhum registro de backup encontrado.
            </p>
          ) : (
            backups.slice(0, 10).map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2"
              >
                <div>
                  <div className="font-mono text-neutral-100">{b.fileName}</div>
                  <div className="text-[10px] text-neutral-400">
                    {b.backupDate} · {formatBytes(b.sizeBytes)} · remoto: {b.remoteSynced ? "sim" : "não"}
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] ${
                    b.status === "SUCCESS"
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                      : "border-amber-500/35 bg-amber-500/10 text-amber-300"
                  }`}
                >
                  {b.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </ModuleShell>
  );
};

export const JarvisRoutinesModule: React.FC<OpsModuleProps> = ({ onClose }) => {
  const meta = getModuleMeta("jarvis:routines");
  const { handleApiError } = useAuth();

  const [todayDate, setTodayDate] = useState("");
  const [today, setToday] = useState<DailyRoutine[]>([]);
  const [all, setAll] = useState<DailyRoutine[]>([]);
  const [gmail, setGmail] = useState<GmailStatusSnapshot | null>(null);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("SAÚDE");
  const [scheduleType, setScheduleType] = useState<RoutineScheduleType>("DAILY");
  const [targetTime, setTargetTime] = useState("08:30");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [todayRes, allRes, gmailRes] = await Promise.all([
        hudApi.listTodayRoutines(),
        hudApi.listRoutines(),
        hudApi.getGmailStatus().catch(() => null),
      ]);
      setTodayDate(todayRes.dateCuiaba);
      setToday(todayRes.routines);
      setAll(allRes);
      setGmail(gmailRes);
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Erro ao carregar rotinas e status Gmail."));
    } finally {
      setLoading(false);
    }
  }, [handleApiError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleAddRoutine(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await hudApi.createRoutine({
        title: title.trim(),
        category,
        scheduleType,
        targetTime: targetTime || null,
        priority: "NORMAL",
        active: true,
      });
      setTitle("");
      setNotice("Rotina salva.");
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao salvar rotina."));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number) {
    setBusy(true);
    try {
      await hudApi.deleteRoutine(id);
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao excluir rotina."));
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
        `Gmail triagem: ${res.fetchedCount} e-mail(s) lidos, ${res.newlyTriagedCount} novos e ${res.createdInboxCount} enviados para Inbox.`
      );
      await load();
    } catch (err) {
      handleApiError(err);
      setError(extractErrorMessage(err, "Falha ao executar triagem Gmail."));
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
      {/* Bloco Gmail */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
        <div className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-cyan-300" />
          <div>
            <div className="font-medium text-white">
              Gmail Triage · {gmail?.configured ? (gmail.enabled ? "Habilitado" : "Desabilitado") : "Não configurado"}
            </div>
            <div className="text-[10px] text-neutral-400">
              Total triados: {gmail?.totalTriaged ?? 0} · Último ciclo: {gmail?.lastTriagedCount ?? 0}
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !gmail?.configured}
          onClick={() => void handleGmailTriage()}
          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] text-cyan-200 disabled:opacity-40"
        >
          <Send className="h-3 w-3" />
          Triar e-mails
        </button>
      </div>

      {/* Nova rotina */}
      <form onSubmit={handleAddRoutine} className="flex flex-wrap gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nova rotina (ex: Checar backups semanais)"
          className="min-w-[200px] flex-1 rounded-lg border border-white/10 bg-black/50 px-2.5 py-1.5 text-xs text-white focus:border-cyan-400/50 focus:outline-none"
        />
        <input
          type="text"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="w-24 rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 text-xs text-white"
        />
        <select
          value={scheduleType}
          onChange={(e) => setScheduleType(e.target.value as RoutineScheduleType)}
          className="rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 text-xs text-white"
        >
          <option value="DAILY">DAILY</option>
          <option value="WEEKLY">WEEKLY</option>
          <option value="MONTHLY">MONTHLY</option>
          <option value="ONCE">ONCE</option>
        </select>
        <input
          type="time"
          value={targetTime}
          onChange={(e) => setTargetTime(e.target.value)}
          className="rounded-lg border border-white/10 bg-black/50 px-2 py-1.5 text-xs text-white"
        />
        <button
          type="submit"
          disabled={busy || !title.trim()}
          className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/15 px-3 py-1.5 text-xs text-cyan-200 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Criar
        </button>
      </form>

      {/* Rotinas de hoje vs Todas */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-black/40 p-2.5">
          <div className="mb-1.5 font-medium text-cyan-200">Agenda de hoje ({todayDate || "Cuiabá"})</div>
          {today.length === 0 ? (
            <p className="text-[11px] text-neutral-500">Sem rotinas agendadas para hoje.</p>
          ) : (
            <ul className="space-y-1">
              {today.map((r) => (
                <li key={r.id} className="flex items-center justify-between rounded-lg bg-white/[0.03] px-2 py-1">
                  <span className="truncate text-neutral-100">{r.title}</span>
                  <span className="font-mono text-[10px] text-neutral-400">{r.targetTime || r.scheduleType}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-white/10 bg-black/40 p-2.5">
          <div className="mb-1.5 font-medium text-neutral-200">Todas as rotinas ({all.length})</div>
          <ul className="max-h-44 space-y-1 overflow-y-auto">
            {all.map((r) => (
              <li
                key={r.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2 py-1"
              >
                <span className="truncate text-neutral-200">
                  {r.title} <span className="text-[10px] text-neutral-500">({r.scheduleType})</span>
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDelete(r.id)}
                  aria-label={`Remover rotina ${r.title}`}
                  className="text-neutral-500 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </ModuleShell>
  );
};
