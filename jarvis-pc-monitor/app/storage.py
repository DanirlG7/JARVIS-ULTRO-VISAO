from __future__ import annotations

import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.models import PeriodStats, TelemetrySnapshot, WatcherAlert


class TelemetryStore:
    """Thread-safe SQLite store for sensor history, autonomous alerts, and daily check-ins."""

    def __init__(self, db_path: str | Path) -> None:
        self.db_path = str(db_path)
        if self.db_path != ":memory:":
            Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS samples (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ts TEXT NOT NULL,
                    cpu_pct REAL NOT NULL,
                    gpu_pct INTEGER,
                    gpu_temp_c INTEGER,
                    gpu_hotspot_c INTEGER,
                    gpu_power_w INTEGER,
                    ram_pct REAL NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_samples_ts ON samples(ts);

                CREATE TABLE IF NOT EXISTS alerts (
                    id TEXT PRIMARY KEY,
                    ts TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    code TEXT NOT NULL,
                    title TEXT NOT NULL,
                    message TEXT NOT NULL,
                    acknowledged INTEGER NOT NULL DEFAULT 0
                );
                CREATE INDEX IF NOT EXISTS idx_alerts_ts ON alerts(ts);

                CREATE TABLE IF NOT EXISTS routine_runs (
                    slot TEXT NOT NULL,
                    run_date TEXT NOT NULL,
                    ts TEXT NOT NULL,
                    PRIMARY KEY (slot, run_date)
                );
                """
            )
            self._conn.commit()

    def save_sample(self, snap: TelemetrySnapshot) -> None:
        """Persist one telemetry sample for historical period summaries."""
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO samples (ts, cpu_pct, gpu_pct, gpu_temp_c, gpu_hotspot_c, gpu_power_w, ram_pct)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    snap.timestamp,
                    snap.cpu.utilization_pct,
                    snap.gpu.utilization_pct,
                    snap.gpu.temp_edge_c,
                    snap.gpu.temp_hotspot_c,
                    snap.gpu.power_watts,
                    snap.memory.percent,
                ),
            )
            self._conn.commit()

    def save_alert(self, alert: WatcherAlert) -> None:
        """Persist an emitted alert or autonomous action event."""
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO alerts (id, ts, severity, code, title, message, acknowledged)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    alert.id,
                    alert.timestamp,
                    alert.severity,
                    alert.code,
                    alert.title,
                    alert.message,
                    1 if alert.acknowledged else 0,
                ),
            )
            self._conn.commit()

    def list_alerts(self, limit: int = 50) -> list[WatcherAlert]:
        """Return newest alerts first."""
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, ts, severity, code, title, message, acknowledged FROM alerts ORDER BY ts DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [
            WatcherAlert(
                id=r["id"],
                timestamp=r["ts"],
                severity=r["severity"],
                code=r["code"],
                title=r["title"],
                message=r["message"],
                acknowledged=bool(r["acknowledged"]),
            )
            for r in rows
        ]

    def acknowledge_all(self) -> int:
        """Mark all stored alerts as acknowledged."""
        with self._lock:
            cur = self._conn.execute("UPDATE alerts SET acknowledged = 1 WHERE acknowledged = 0")
            self._conn.commit()
            return cur.rowcount

    def get_period_stats(self, hours: int = 8) -> PeriodStats:
        """Aggregate averages and peaks over the last N hours."""
        cutoff = (datetime.now(timezone.utc).astimezone() - timedelta(hours=hours)).isoformat(timespec="seconds")
        with self._lock:
            row = self._conn.execute(
                """
                SELECT
                    COUNT(*) AS cnt,
                    AVG(cpu_pct) AS cpu_avg,
                    MAX(cpu_pct) AS cpu_max,
                    AVG(gpu_pct) AS gpu_avg,
                    MAX(gpu_pct) AS gpu_max,
                    MAX(gpu_temp_c) AS gpu_temp_max,
                    MAX(gpu_hotspot_c) AS gpu_hotspot_max,
                    MAX(gpu_power_w) AS gpu_power_max,
                    MAX(ram_pct) AS ram_max
                FROM samples
                WHERE ts >= ?
                """,
                (cutoff,),
            ).fetchone()
            alert_row = self._conn.execute(
                "SELECT COUNT(*) AS acnt FROM alerts WHERE ts >= ? AND severity IN ('warning', 'critical')",
                (cutoff,),
            ).fetchone()

        cnt = int(row["cnt"] or 0) if row else 0
        return PeriodStats(
            sample_count=cnt,
            cpu_avg_pct=round(float(row["cpu_avg"] or 0.0), 1),
            cpu_max_pct=round(float(row["cpu_max"] or 0.0), 1),
            gpu_avg_pct=round(float(row["gpu_avg"] or 0.0), 1),
            gpu_max_pct=round(float(row["gpu_max"] or 0.0), 1),
            gpu_temp_max_c=int(row["gpu_temp_max"]) if row["gpu_temp_max"] is not None else None,
            gpu_hotspot_max_c=int(row["gpu_hotspot_max"]) if row["gpu_hotspot_max"] is not None else None,
            gpu_power_max_w=int(row["gpu_power_max"]) if row["gpu_power_max"] is not None else None,
            ram_max_pct=round(float(row["ram_max"] or 0.0), 1),
            alerts_count=int(alert_row["acnt"] or 0) if alert_row else 0,
        )

    def has_routine_run(self, slot: str, run_date: str) -> bool:
        """Check whether a daily routine slot already ran on run_date (YYYY-MM-DD)."""
        with self._lock:
            row = self._conn.execute(
                "SELECT 1 FROM routine_runs WHERE slot = ? AND run_date = ?",
                (slot, run_date),
            ).fetchone()
        return row is not None

    def mark_routine_run(self, slot: str, run_date: str, ts: str) -> None:
        """Record execution of a scheduled routine slot."""
        with self._lock:
            self._conn.execute(
                "INSERT OR REPLACE INTO routine_runs (slot, run_date, ts) VALUES (?, ?, ?)",
                (slot, run_date, ts),
            )
            self._conn.commit()

    def prune_old(self, max_sample_days: int = 7, max_alerts: int = 500) -> int:
        """Delete samples older than retention window and keep newest N alerts."""
        cutoff = (datetime.now(timezone.utc).astimezone() - timedelta(days=max_sample_days)).isoformat(
            timespec="seconds"
        )
        deleted = 0
        with self._lock:
            cur_samples = self._conn.execute("DELETE FROM samples WHERE ts < ?", (cutoff,))
            deleted += max(0, cur_samples.rowcount or 0)
            cur_alerts = self._conn.execute(
                """
                DELETE FROM alerts
                WHERE id NOT IN (
                    SELECT id FROM alerts ORDER BY ts DESC LIMIT ?
                )
                """,
                (max(10, max_alerts),),
            )
            deleted += max(0, cur_alerts.rowcount or 0)
            self._conn.commit()
        return deleted

    def close(self) -> None:
        """Close SQLite connection."""
        with self._lock:
            self._conn.close()
