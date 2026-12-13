from __future__ import annotations

from collections import deque
from dataclasses import dataclass
from datetime import datetime
import threading
import time
from typing import Callable
import uuid

from app.collectors.aggregator import TelemetryAggregator
from app.models import (
    AutonomyConfig,
    JarvisBriefing,
    PeriodStats,
    TelemetrySnapshot,
    WatcherAlert,
)
from app.power_actions import set_power_plan
from app.storage import TelemetryStore


@dataclass
class _RuleSpec:
    code: str
    severity: str
    title: str
    predicate: Callable[[TelemetrySnapshot, AutonomyConfig], str | None]


def _rule_gpu_temp(snap: TelemetrySnapshot, cfg: AutonomyConfig) -> str | None:
    gpu = snap.gpu
    if not gpu.available:
        return None
    if gpu.temp_edge_c is not None and gpu.temp_edge_c >= cfg.gpu_temp_warn_c:
        return f"GPU em {gpu.temp_edge_c} C (limite configurado: {cfg.gpu_temp_warn_c} C)."
    if gpu.temp_hotspot_c is not None and gpu.temp_hotspot_c >= cfg.gpu_hotspot_warn_c:
        return f"Hotspot da GPU em {gpu.temp_hotspot_c} C (limite: {cfg.gpu_hotspot_warn_c} C)."
    return None


def _rule_gpu_fan_stuck(snap: TelemetrySnapshot, _cfg: AutonomyConfig) -> str | None:
    gpu = snap.gpu
    if not gpu.available or gpu.temp_edge_c is None or gpu.fan_rpm is None:
        return None
    if gpu.temp_edge_c >= 68 and (gpu.utilization_pct or 0) >= 40 and gpu.fan_rpm == 0:
        return f"GPU em {gpu.temp_edge_c} C com {gpu.utilization_pct}% de uso, mas fan marcando 0 RPM."
    return None


def _rule_cpu_high_idle(snap: TelemetrySnapshot, cfg: AutonomyConfig) -> str | None:
    gpu_load = snap.gpu.utilization_pct if snap.gpu.available and snap.gpu.utilization_pct is not None else 0
    if snap.cpu.utilization_pct >= cfg.cpu_idle_warn_pct and gpu_load < 15:
        top = snap.top_processes[0].name if snap.top_processes else "processo desconhecido"
        return f"CPU em {snap.cpu.utilization_pct}% mesmo fora de jogo (maior processo: {top})."
    return None


def _rule_ram_high(snap: TelemetrySnapshot, cfg: AutonomyConfig) -> str | None:
    if snap.memory.percent >= cfg.ram_warn_pct:
        return f"RAM em {snap.memory.percent}% ({snap.memory.used_gb:.1f}/{snap.memory.total_gb:.1f} GB)."
    return None


def _rule_disk_low(snap: TelemetrySnapshot, cfg: AutonomyConfig) -> str | None:
    for disk in snap.disks:
        free_pct = 100.0 - disk.percent
        if free_pct <= cfg.disk_free_warn_pct or disk.free_gb < 15.0:
            return f"Disco {disk.mount} com apenas {disk.free_gb:.1f} GB livres ({free_pct:.1f}%)."
    return None


RULES: tuple[_RuleSpec, ...] = (
    _RuleSpec("GPU_TEMP_HIGH", "warning", "Temperatura da GPU elevada", _rule_gpu_temp),
    _RuleSpec("GPU_FAN_STUCK", "critical", "Fan da GPU parada sob carga", _rule_gpu_fan_stuck),
    _RuleSpec("CPU_HIGH_IDLE", "warning", "Uso alto de CPU fora de jogo", _rule_cpu_high_idle),
    _RuleSpec("RAM_HIGH", "warning", "Memoria RAM perto do limite", _rule_ram_high),
    _RuleSpec("DISK_LOW", "warning", "Espaco em disco baixo", _rule_disk_low),
)


class AutonomousWatcher:
    """Continuous low-overhead hardware watcher + 3x/day Jarvis briefing generator."""

    def __init__(
        self,
        aggregator: TelemetryAggregator,
        store: TelemetryStore,
        config: AutonomyConfig | None = None,
    ) -> None:
        self.aggregator = aggregator
        self.store = store
        self.config = config or AutonomyConfig()

        self._lock = threading.Lock()
        self._history: deque[TelemetrySnapshot] = deque(maxlen=360)
        self._latest: TelemetrySnapshot | None = None
        self._breach_since: dict[str, float] = {}
        self._last_alert_at: dict[str, float] = {}
        self._last_db_save_mono: float = 0.0
        self._last_prune_mono: float = 0.0
        self._idle_since_mono: float | None = None
        self._gaming_since_mono: float | None = None
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        """Start the background telemetry polling thread."""
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._run_loop, name="jarvis-watcher", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        """Stop background polling cleanly."""
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=3.0)

    def _run_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                self.tick()
            except Exception:
                pass
            self._stop_event.wait(max(0.5, self.config.sample_interval_sec))

    def tick(self, now_dt: datetime | None = None, mono_ts: float | None = None) -> TelemetrySnapshot:
        """Collect one snapshot, persist periodically, evaluate rules, and check daily slots."""
        snap = self.aggregator.collect()
        now_mono = mono_ts if mono_ts is not None else time.monotonic()
        current_dt = now_dt or datetime.now().astimezone()

        with self._lock:
            self._latest = snap
            self._history.append(snap)

        if self._last_db_save_mono == 0.0 or (now_mono - self._last_db_save_mono) >= 10.0:
            self.store.save_sample(snap)
            self._last_db_save_mono = now_mono

        if self._last_prune_mono == 0.0 or (now_mono - self._last_prune_mono) >= 3600.0:
            self.store.prune_old()
            self._last_prune_mono = now_mono

        if self.config.enabled:
            self.evaluate_snapshot(snap, now_mono=now_mono)
            self._maybe_adjust_power_plan(snap, now_mono=now_mono)
            self._check_scheduled_slots(snap, current_dt)

        return snap

    def evaluate_snapshot(self, snap: TelemetrySnapshot, now_mono: float | None = None) -> list[WatcherAlert]:
        """Evaluate all rules with sustained duration hysteresis and per-rule cooldown."""
        ts_mono = now_mono if now_mono is not None else time.monotonic()
        emitted: list[WatcherAlert] = []

        for rule in RULES:
            detail = rule.predicate(snap, self.config)
            if detail is None:
                self._breach_since.pop(rule.code, None)
                continue

            first_seen = self._breach_since.setdefault(rule.code, ts_mono)
            if (ts_mono - first_seen) < self.config.sustained_seconds:
                continue

            last_sent = self._last_alert_at.get(rule.code)
            if last_sent is not None and (ts_mono - last_sent) < self.config.cooldown_seconds:
                continue

            self._last_alert_at[rule.code] = ts_mono
            alert = WatcherAlert(
                id=uuid.uuid4().hex[:12],
                timestamp=snap.timestamp,
                severity=rule.severity,  # type: ignore[arg-type]
                code=rule.code,
                title=rule.title,
                message=detail,
            )
            self.store.save_alert(alert)
            emitted.append(alert)

        return emitted

    def _maybe_adjust_power_plan(self, snap: TelemetrySnapshot, now_mono: float) -> None:
        if not self.config.auto_power_plan or not snap.power_plan.guid:
            self._idle_since_mono = None
            self._gaming_since_mono = None
            return

        gpu_load = snap.gpu.utilization_pct if snap.gpu.available and snap.gpu.utilization_pct is not None else 0
        plan_lower = snap.power_plan.name.lower()

        if gpu_load >= 45:
            self._idle_since_mono = None
            first = self._gaming_since_mono or now_mono
            self._gaming_since_mono = first
            if (now_mono - first) >= 12 and "alto" not in plan_lower and "high" not in plan_lower:
                ok, msg = set_power_plan("Alto desempenho", snap.power_plan.available_plans)
                if ok:
                    self._record_info_event(
                        snap.timestamp,
                        "AUTO_POWER_HIGH",
                        "Plano ajustado para carga pesada",
                        f"GPU em {gpu_load}% sustentado. {msg}.",
                    )
                    self.aggregator.win32.read_power_plan(force_refresh=True)
        elif gpu_load < 15 and snap.cpu.utilization_pct < 25:
            self._gaming_since_mono = None
            first = self._idle_since_mono or now_mono
            self._idle_since_mono = first
            if (now_mono - first) >= 90 and ("alto" in plan_lower or "maximo" in plan_lower or "máximo" in plan_lower):
                ok, msg = set_power_plan("Equilibrado", snap.power_plan.available_plans)
                if ok:
                    self._record_info_event(
                        snap.timestamp,
                        "AUTO_POWER_BALANCED",
                        "Plano reduzido para Equilibrado",
                        f"PC ocioso (CPU {snap.cpu.utilization_pct}%, GPU {gpu_load}%). {msg}.",
                    )
                    self.aggregator.win32.read_power_plan(force_refresh=True)
        else:
            self._idle_since_mono = None
            self._gaming_since_mono = None

    def _check_scheduled_slots(self, snap: TelemetrySnapshot, now_dt: datetime) -> None:
        run_date = now_dt.strftime("%Y-%m-%d")
        hhmm = now_dt.strftime("%H:%M")

        # Find the latest slot whose scheduled time has passed today, so startup doesn't burst old slots.
        elapsed = [
            (slot, sched)
            for slot, sched in self.config.schedule_slots.items()
            if hhmm >= sched and not self.store.has_routine_run(slot, run_date)
        ]
        if not elapsed:
            return

        slot, sched = max(elapsed, key=lambda item: item[1])
        self.store.mark_routine_run(slot, run_date, snap.timestamp)
        briefing = self.build_briefing(slot=slot, current=snap)  # type: ignore[arg-type]
        self._record_info_event(
            snap.timestamp,
            f"ROUTINE_{slot.upper()}",
            f"Check-in automatico ({slot.capitalize()})",
            briefing.speech_summary,
        )

    def _record_info_event(self, ts: str, code: str, title: str, message: str) -> None:
        self.store.save_alert(
            WatcherAlert(
                id=uuid.uuid4().hex[:12],
                timestamp=ts,
                severity="info",
                code=code,
                title=title,
                message=message,
            )
        )

    def get_latest(self) -> TelemetrySnapshot:
        """Return latest cached snapshot or collect immediately on cold start."""
        with self._lock:
            if self._latest is not None:
                return self._latest
        return self.tick()

    def get_history(self, minutes: int = 10) -> list[TelemetrySnapshot]:
        """Return recent ring-buffer samples for live charts."""
        max_points = max(1, int((minutes * 60) / max(0.5, self.config.sample_interval_sec)))
        with self._lock:
            return list(self._history)[-max_points:]

    def build_briefing(
        self,
        slot: str = "sob_demanda",
        current: TelemetrySnapshot | None = None,
    ) -> JarvisBriefing:
        """Build structured status briefing + spoken Portuguese text for Jarvis."""
        snap = current or self.get_latest()
        hours = {"manha": 12, "tarde": 6, "noite": 14, "sob_demanda": 8}.get(slot, 8)
        stats: PeriodStats = self.store.get_period_stats(hours=hours)

        recommendations: list[str] = []
        health = "saudavel"

        if stats.alerts_count > 0:
            health = "atencao"
            recommendations.append(f"Houve {stats.alerts_count} alerta(s) de hardware nas ultimas {hours}h; revise o log de eventos.")

        if snap.gpu.available and snap.gpu.temp_edge_c is not None and snap.gpu.temp_edge_c >= self.config.gpu_temp_warn_c:
            health = "critico"
            recommendations.append("GPU acima do limite termico agora; verifique ventilacao do gabinete e curva de fans.")

        if snap.memory.percent >= self.config.ram_warn_pct:
            health = "atencao" if health == "saudavel" else health
            recommendations.append("Memoria RAM perto do limite; vale fechar abas ou aplicativos pesados em segundo plano.")

        for d in snap.disks:
            if (100.0 - d.percent) <= self.config.disk_free_warn_pct or d.free_gb < 15.0:
                health = "atencao" if health == "saudavel" else health
                recommendations.append(f"Unidade {d.mount} com pouco espaco livre ({d.free_gb:.1f} GB).")

        plan_lower = snap.power_plan.name.lower()
        gpu_idle = (snap.gpu.utilization_pct or 0) < 15 if snap.gpu.available else True
        if ("alto" in plan_lower or "máximo" in plan_lower or "maximo" in plan_lower) and gpu_idle and snap.cpu.utilization_pct < 30:
            recommendations.append(
                "O PC esta ocioso no plano Alto desempenho; mudar para Equilibrado reduz clock minimo, calor e consumo."
            )

        if not snap.lhm_connected:
            recommendations.append(
                "Opcional: ligue o Remote Web Server do LibreHardwareMonitor na porta 8085 para incluir temperatura do Ryzen 5 5600 e fans da placa-mae."
            )

        greeting = {
            "manha": "Bom dia, chefe. Resumo da manha do sistema:",
            "tarde": "Boa tarde, chefe. Check-in da tarde do hardware:",
            "noite": "Boa noite, chefe. Fechamento diario do PC:",
            "sob_demanda": "Status em tempo real para o Jarvis:",
        }.get(slot, "Resumo do sistema:")

        gpu_part = "GPU indisponivel"
        if snap.gpu.available:
            util = f"{snap.gpu.utilization_pct}%" if snap.gpu.utilization_pct is not None else "N/D"
            edge = f"{snap.gpu.temp_edge_c} C" if snap.gpu.temp_edge_c is not None else "N/D"
            hot = f"{snap.gpu.temp_hotspot_c} C" if snap.gpu.temp_hotspot_c is not None else "N/D"
            fan = f"{snap.gpu.fan_rpm} RPM" if snap.gpu.fan_rpm is not None else "N/D"
            pwr = f"{snap.gpu.power_watts} W" if snap.gpu.power_watts is not None else "N/D"
            gpu_part = (
                f"{snap.gpu.name} em {util} de uso, "
                f"{edge} (hotspot {hot}), "
                f"fan {fan}, consumo {pwr}"
            )
            if stats.gpu_temp_max_c is not None:
                gpu_part += f" (maxima do periodo: {stats.gpu_temp_max_c} C)"

        cpu_part = f"CPU {snap.cpu.name} em {snap.cpu.utilization_pct}%"
        if snap.cpu.current_mhz:
            cpu_part += f" a {snap.cpu.current_mhz} MHz"
        if snap.cpu.temp_c is not None:
            cpu_part += f" ({snap.cpu.temp_c} C)"

        disk_summary = ", ".join(f"{d.mount} {d.free_gb:.0f} GB livres" for d in snap.disks) or "sem discos"
        headline = f"Sistema {health.upper()} | CPU {snap.cpu.utilization_pct}% | RAM {snap.memory.percent}%"
        if snap.gpu.available and snap.gpu.temp_edge_c is not None:
            headline += f" | GPU {snap.gpu.temp_edge_c} C ({snap.gpu.utilization_pct}%)"

        speech_summary = (
            f"{greeting} {cpu_part}. {gpu_part}. "
            f"RAM em {snap.memory.percent}% ({snap.memory.used_gb:.1f} de {snap.memory.total_gb:.1f} GB). "
            f"Armazenamento: {disk_summary}. Plano de energia ativo: {snap.power_plan.name}. "
            f"Picos no periodo: CPU {stats.cpu_max_pct}%, RAM {stats.ram_max_pct}%."
        )

        return JarvisBriefing(
            slot=slot,  # type: ignore[arg-type]
            generated_at=snap.timestamp,
            health_status=health,  # type: ignore[arg-type]
            headline=headline,
            speech_summary=speech_summary,
            recommendations=recommendations,
            period_stats=stats,
            current=snap,
        )

    def simulate_check(self, slot: str) -> JarvisBriefing:
        """Run a scheduled check-in immediately and log it to the autonomous timeline."""
        snap = self.tick()
        briefing = self.build_briefing(slot=slot, current=snap)
        self._record_info_event(
            snap.timestamp,
            f"SIM_ROUTINE_{slot.upper()}",
            f"Simulacao de check-in ({slot.capitalize()})",
            briefing.speech_summary,
        )
        return briefing
