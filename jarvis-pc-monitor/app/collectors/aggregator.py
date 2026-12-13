from __future__ import annotations

from datetime import datetime, timezone

from app.collectors.amd_adl import AmdAdlCollector
from app.collectors.lhm_bridge import LibreHardwareMonitorBridge
from app.collectors.win32_system import Win32SystemCollector
from app.models import TelemetrySnapshot


class TelemetryAggregator:
    """Combines OS telemetry, AMD Radeon ADL2 sensors, and optional LHM thermal/fan data."""

    def __init__(
        self,
        win32: Win32SystemCollector | None = None,
        adl: AmdAdlCollector | None = None,
        lhm: LibreHardwareMonitorBridge | None = None,
    ) -> None:
        self.win32 = win32 or Win32SystemCollector()
        self.adl = adl or AmdAdlCollector()
        self.lhm = lhm or LibreHardwareMonitorBridge()

    def collect(self, force_power_refresh: bool = False) -> TelemetrySnapshot:
        """Collect one unified snapshot across all available hardware & OS sources."""
        sys_data = self.win32.read_all(force_power_refresh=force_power_refresh)
        gpu = self.adl.read()
        lhm_data = self.lhm.read()

        cpu = sys_data["cpu"]
        notes: list[str] = []
        if lhm_data.connected:
            cpu.temp_c = lhm_data.cpu_temp_c
            cpu.power_watts = lhm_data.cpu_power_watts
            cpu.temp_source = "LibreHardwareMonitor"
        else:
            notes.append(
                "Temperatura da CPU e RPM das fans do gabinete exigem driver externo (ex.: LibreHardwareMonitor Web Server em 127.0.0.1:8085)."
            )

        if not gpu.available:
            notes.append(f"Telemetria GPU AMD indisponivel: {gpu.source}")

        return TelemetrySnapshot(
            timestamp=datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
            uptime_seconds=sys_data["uptime_seconds"],
            cpu=cpu,
            gpu=gpu,
            memory=sys_data["memory"],
            disks=sys_data["disks"],
            chassis_fans=lhm_data.chassis_fans,
            top_processes=sys_data["top_processes"],
            power_plan=sys_data["power_plan"],
            lhm_connected=lhm_data.connected,
            notes=notes,
        )

    def close(self) -> None:
        """Release underlying native handles."""
        self.adl.close()
