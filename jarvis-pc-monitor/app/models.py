from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class GpuMetrics(BaseModel):
    """Real-time AMD GPU telemetry from ADL2 (or fallback)."""

    available: bool = False
    source: str = "unavailable"
    name: str = "GPU"
    memory_type: str | None = None
    vram_total_mb: int | None = None
    vram_used_mb: int | None = None
    vram_percent: float | None = None
    utilization_pct: int | None = None
    memory_activity_pct: int | None = None
    temp_edge_c: int | None = None
    temp_hotspot_c: int | None = None
    fan_rpm: int | None = None
    fan_pct: int | None = None
    core_clock_mhz: int | None = None
    mem_clock_mhz: int | None = None
    voltage_mv: int | None = None
    power_watts: int | None = None
    pcie_speed: int | None = None
    pcie_lanes: int | None = None


class FanReading(BaseModel):
    """Motherboard or chassis fan reading from optional LibreHardwareMonitor."""

    name: str
    rpm: int


class CpuMetrics(BaseModel):
    """Real-time CPU telemetry from Win32 APIs and optional LHM thermal bridge."""

    name: str = "CPU"
    logical_cores: int = 1
    utilization_pct: float = 0.0
    current_mhz: int | None = None
    max_mhz: int | None = None
    temp_c: float | None = None
    temp_source: str = "requer LibreHardwareMonitor"
    power_watts: float | None = None


class MemoryMetrics(BaseModel):
    """System RAM telemetry."""

    total_gb: float
    used_gb: float
    available_gb: float
    percent: float


class DiskMetrics(BaseModel):
    """Logical fixed disk capacity telemetry."""

    mount: str
    total_gb: float
    used_gb: float
    free_gb: float
    percent: float


class ProcessInfo(BaseModel):
    """Running process resource snapshot."""

    pid: int
    name: str
    ram_mb: float
    cpu_pct: float = 0.0
    vram_mb: float = 0.0
    vram_shared_mb: float = 0.0


class FilteredProcessItem(BaseModel):
    """Filtered or grouped process row returned for RAM and VRAM analysis."""

    key: str
    name: str
    pids: list[int] = Field(default_factory=list)
    process_count: int = 1
    ram_mb: float = 0.0
    vram_mb: float = 0.0
    vram_shared_mb: float = 0.0
    cpu_pct: float = 0.0
    category: Literal["optional", "app", "protected"] = "app"
    category_reason: str = ""
    can_close: bool = True


class ProcessFilterResponse(BaseModel):
    """Filtered RAM and VRAM process breakdown alongside system totals."""

    total_ram_gb: float
    used_ram_gb: float
    vram_total_mb: int | None = None
    vram_used_mb: int | None = None
    filtered_ram_mb: float = 0.0
    filtered_vram_mb: float = 0.0
    filtered_vram_shared_mb: float = 0.0
    optional_count: int = 0
    optional_ram_mb: float = 0.0
    optional_vram_mb: float = 0.0
    items: list[FilteredProcessItem] = Field(default_factory=list)


class CloseProcessesRequest(BaseModel):
    """Explicit request to close non-protected user/background processes."""

    app_name: str | None = None
    pids: list[int] = Field(default_factory=list)


class CloseProcessesResponse(BaseModel):
    """Result summary for process termination request."""

    closed_pids: list[int] = Field(default_factory=list)
    closed_names: list[str] = Field(default_factory=list)
    skipped: list[str] = Field(default_factory=list)
    freed_ram_mb: float = 0.0
    freed_vram_mb: float = 0.0
    message: str = ""


class PowerPlanInfo(BaseModel):
    """Active Windows power scheme."""

    guid: str
    name: str
    available_plans: list[dict[str, str]] = Field(default_factory=list)


class TelemetrySnapshot(BaseModel):
    """Complete hardware and OS snapshot exposed to Jarvis and the UI."""

    timestamp: str
    uptime_seconds: int
    cpu: CpuMetrics
    gpu: GpuMetrics
    memory: MemoryMetrics
    disks: list[DiskMetrics] = Field(default_factory=list)
    chassis_fans: list[FanReading] = Field(default_factory=list)
    top_processes: list[ProcessInfo] = Field(default_factory=list)
    power_plan: PowerPlanInfo
    lhm_connected: bool = False
    notes: list[str] = Field(default_factory=list)


class WatcherAlert(BaseModel):
    """Autonomous monitoring event emitted by the background watcher."""

    id: str
    timestamp: str
    severity: Literal["info", "warning", "critical"]
    code: str
    title: str
    message: str
    acknowledged: bool = False


class AutonomyConfig(BaseModel):
    """Configurable thresholds and autonomous behavior for the Jarvis watcher."""

    enabled: bool = True
    sample_interval_sec: float = 2.0
    gpu_temp_warn_c: int = 82
    gpu_hotspot_warn_c: int = 95
    cpu_idle_warn_pct: float = 75.0
    ram_warn_pct: float = 88.0
    disk_free_warn_pct: float = 10.0
    sustained_seconds: int = 14
    cooldown_seconds: int = 120
    auto_power_plan: bool = False
    schedule_slots: dict[str, str] = Field(
        default_factory=lambda: {"manha": "08:00", "tarde": "14:00", "noite": "21:00"}
    )


class PeriodStats(BaseModel):
    """Aggregated hardware extremes for a reporting period."""

    sample_count: int = 0
    cpu_avg_pct: float = 0.0
    cpu_max_pct: float = 0.0
    gpu_avg_pct: float = 0.0
    gpu_max_pct: float = 0.0
    gpu_temp_max_c: int | None = None
    gpu_hotspot_max_c: int | None = None
    gpu_power_max_w: int | None = None
    ram_max_pct: float = 0.0
    alerts_count: int = 0


class JarvisBriefing(BaseModel):
    """Structured report and natural-language speech ready for Jarvis."""

    slot: Literal["manha", "tarde", "noite", "sob_demanda"]
    generated_at: str
    health_status: Literal["saudavel", "atencao", "critico"]
    headline: str
    speech_summary: str
    recommendations: list[str] = Field(default_factory=list)
    period_stats: PeriodStats
    current: TelemetrySnapshot
