from __future__ import annotations

import ctypes
import threading
from pathlib import Path

from app.models import GpuMetrics

ADL_MAX_PATH = 256
ADL_PMLOG_MAX_SENSORS = 256

# Verified against AMD Display Library (adl_defines.h) ADL_PMLOG_SENSORS
PMLOG_CLK_GFXCLK = 1
PMLOG_CLK_MEMCLK = 2
PMLOG_TEMP_EDGE = 8
PMLOG_FAN_RPM = 14
PMLOG_FAN_PCT = 15
PMLOG_ACTIVITY_GFX = 19
PMLOG_ACTIVITY_MEM = 20
PMLOG_GFX_VOLTAGE = 21
PMLOG_ASIC_POWER = 23
PMLOG_TEMP_HOTSPOT = 27
PMLOG_BUS_SPEED = 40
PMLOG_BUS_LANES = 41


class _AdapterInfo(ctypes.Structure):
    _fields_ = [
        ("iSize", ctypes.c_int),
        ("iAdapterIndex", ctypes.c_int),
        ("strUDID", ctypes.c_char * ADL_MAX_PATH),
        ("iBusNumber", ctypes.c_int),
        ("iDeviceNumber", ctypes.c_int),
        ("iFunctionNumber", ctypes.c_int),
        ("iVendorID", ctypes.c_int),
        ("strAdapterName", ctypes.c_char * ADL_MAX_PATH),
        ("strDisplayName", ctypes.c_char * ADL_MAX_PATH),
        ("iPresent", ctypes.c_int),
        ("iExist", ctypes.c_int),
        ("strDriverPath", ctypes.c_char * ADL_MAX_PATH),
        ("strDriverPathExt", ctypes.c_char * ADL_MAX_PATH),
        ("strPNPString", ctypes.c_char * ADL_MAX_PATH),
        ("iOSDisplayIndex", ctypes.c_int),
    ]


class _ADLSingleSensorData(ctypes.Structure):
    _fields_ = [
        ("supported", ctypes.c_int),
        ("value", ctypes.c_int),
    ]


class _ADLPMLogDataOutput(ctypes.Structure):
    _fields_ = [
        ("size", ctypes.c_int),
        ("sensors", _ADLSingleSensorData * ADL_PMLOG_MAX_SENSORS),
    ]


class _ADLMemoryInfo2(ctypes.Structure):
    _fields_ = [
        ("iMemorySize", ctypes.c_int64),
        ("strMemoryType", ctypes.c_char * ADL_MAX_PATH),
        ("iMemoryBandwidth", ctypes.c_int64),
        ("iHyperMemorySize", ctypes.c_int64),
        ("iInvisibleMemorySize", ctypes.c_int64),
        ("iVisibleMemorySize", ctypes.c_int64),
    ]


_ALLOC_CALLBACK_TYPE = ctypes.CFUNCTYPE(ctypes.c_void_p, ctypes.c_int)


def resolve_vram_usage(
    dedicated_mb: int | None,
    fallback_mb: int | None,
    total_mb: int | None,
) -> tuple[int | None, float | None]:
    """Select accurate dedicated VRAM MB and compute a bounded percentage."""
    used_mb: int | None = None
    used_dedicated = False
    if dedicated_mb is not None and dedicated_mb >= 0:
        used_mb = int(dedicated_mb)
        used_dedicated = True
    elif fallback_mb is not None and fallback_mb >= 0:
        used_mb = int(fallback_mb)

    if used_mb is not None and total_mb and total_mb > 0:
        if not used_dedicated and used_mb > total_mb:
            # Legacy ADL2_Adapter_VRAMUsage_Get may sum committed + shared memory above physical VRAM.
            used_mb = int(total_mb)
        vram_pct = round(max(0.0, min(100.0, (used_mb / total_mb) * 100.0)), 1)
        return used_mb, vram_pct

    return used_mb, None


class AmdAdlCollector:
    """Thread-safe reader for AMD Radeon GPU telemetry via atiadlxx.dll (ADL2)."""

    DLL_PATH = Path(r"C:\Windows\System32\atiadlxx.dll")

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._adl = None
        self._ctx = ctypes.c_void_p()
        self._alloc_keepalive: list[ctypes.Array[ctypes.c_char]] = []
        self._alloc_cb = self._make_alloc_callback()
        self._adapter_index: int | None = None
        self._adapter_name: str = "AMD Radeon"
        self._vram_total_mb: int | None = None
        self._memory_type: str | None = None
        self._init_error: str | None = None
        self._initialize()

    def _make_alloc_callback(self):
        @_ALLOC_CALLBACK_TYPE
        def _alloc(size: int) -> int:
            buf = ctypes.create_string_buffer(max(size, 1))
            self._alloc_keepalive.append(buf)
            return ctypes.addressof(buf)

        return _alloc

    def _initialize(self) -> None:
        if not self.DLL_PATH.exists():
            self._init_error = "atiadlxx.dll nao encontrada"
            return
        try:
            adl = ctypes.WinDLL(str(self.DLL_PATH))
            adl.ADL2_Main_Control_Create.argtypes = [
                _ALLOC_CALLBACK_TYPE,
                ctypes.c_int,
                ctypes.POINTER(ctypes.c_void_p),
            ]
            adl.ADL2_Main_Control_Create.restype = ctypes.c_int

            ctx = ctypes.c_void_p()
            rc = adl.ADL2_Main_Control_Create(self._alloc_cb, 1, ctypes.byref(ctx))
            if rc != 0 or not ctx:
                self._init_error = f"ADL2_Main_Control_Create falhou (rc={rc})"
                return

            self._adl = adl
            self._ctx = ctx
            self._discover_primary_adapter()
        except Exception as exc:  # pragma: no cover - platform dependent
            self._init_error = str(exc)

    def _discover_primary_adapter(self) -> None:
        assert self._adl is not None
        count = ctypes.c_int()
        if self._adl.ADL2_Adapter_NumberOfAdapters_Get(self._ctx, ctypes.byref(count)) != 0 or count.value <= 0:
            self._init_error = "Nenhum adaptador AMD encontrado"
            return

        infos = (_AdapterInfo * count.value)()
        for item in infos:
            item.iSize = ctypes.sizeof(_AdapterInfo)

        if self._adl.ADL2_Adapter_AdapterInfo_Get(self._ctx, infos, ctypes.sizeof(infos)) != 0:
            self._init_error = "Falha ao ler AdapterInfo"
            return

        for info in infos:
            name = info.strAdapterName.decode("utf-8", errors="replace").strip()
            if info.iExist and name:
                self._adapter_index = info.iAdapterIndex
                self._adapter_name = name
                break

        if self._adapter_index is None:
            self._adapter_index = infos[0].iAdapterIndex
            self._adapter_name = infos[0].strAdapterName.decode("utf-8", errors="replace").strip() or "AMD Radeon"

        mem_info = _ADLMemoryInfo2()
        if self._adl.ADL2_Adapter_MemoryInfo2_Get(self._ctx, self._adapter_index, ctypes.byref(mem_info)) == 0:
            if mem_info.iMemorySize > 0:
                self._vram_total_mb = int(round(mem_info.iMemorySize / (1024 * 1024)))
            mem_type = mem_info.strMemoryType.decode("utf-8", errors="replace").strip()
            self._memory_type = mem_type or None

    def read(self) -> GpuMetrics:
        """Read current AMD GPU metrics; returns unavailable status if ADL is absent."""
        with self._lock:
            if self._adl is None or self._adapter_index is None:
                return GpuMetrics(
                    available=False,
                    source=self._init_error or "adl_unavailable",
                    name=self._adapter_name,
                )

            pm = _ADLPMLogDataOutput()
            pm.size = ctypes.sizeof(_ADLPMLogDataOutput)
            rc = self._adl.ADL2_New_QueryPMLogData_Get(self._ctx, self._adapter_index, ctypes.byref(pm))
            if rc != 0:
                return GpuMetrics(
                    available=False,
                    source=f"ADL2_New_QueryPMLogData_Get rc={rc}",
                    name=self._adapter_name,
                )

            def sensor(index: int) -> int | None:
                item = pm.sensors[index]
                return int(item.value) if item.supported else None

            dedicated_mb: int | None = None
            fallback_mb: int | None = None
            vram_raw = ctypes.c_int()

            ded_fn = getattr(self._adl, "ADL2_Adapter_DedicatedVRAMUsage_Get", None)
            if ded_fn is not None:
                try:
                    if ded_fn(self._ctx, self._adapter_index, ctypes.byref(vram_raw)) == 0 and vram_raw.value >= 0:
                        dedicated_mb = int(vram_raw.value)
                except Exception:
                    dedicated_mb = None

            if dedicated_mb is None:
                vram_fn = getattr(self._adl, "ADL2_Adapter_VRAMUsage_Get", None)
                if vram_fn is not None and vram_fn(self._ctx, self._adapter_index, ctypes.byref(vram_raw)) == 0:
                    if vram_raw.value >= 0:
                        fallback_mb = int(vram_raw.value)

            vram_used_mb, vram_pct = resolve_vram_usage(dedicated_mb, fallback_mb, self._vram_total_mb)

            return GpuMetrics(
                available=True,
                source="AMD ADL2 (atiadlxx.dll)",
                name=self._adapter_name,
                memory_type=self._memory_type,
                vram_total_mb=self._vram_total_mb,
                vram_used_mb=vram_used_mb,
                vram_percent=vram_pct,
                utilization_pct=sensor(PMLOG_ACTIVITY_GFX),
                memory_activity_pct=sensor(PMLOG_ACTIVITY_MEM),
                temp_edge_c=sensor(PMLOG_TEMP_EDGE),
                temp_hotspot_c=sensor(PMLOG_TEMP_HOTSPOT),
                fan_rpm=sensor(PMLOG_FAN_RPM),
                fan_pct=sensor(PMLOG_FAN_PCT),
                core_clock_mhz=sensor(PMLOG_CLK_GFXCLK),
                mem_clock_mhz=sensor(PMLOG_CLK_MEMCLK),
                voltage_mv=sensor(PMLOG_GFX_VOLTAGE),
                power_watts=sensor(PMLOG_ASIC_POWER),
                pcie_speed=sensor(PMLOG_BUS_SPEED),
                pcie_lanes=sensor(PMLOG_BUS_LANES),
            )

    def close(self) -> None:
        """Release ADL2 context cleanly."""
        with self._lock:
            if self._adl is not None and self._ctx:
                try:
                    self._adl.ADL2_Main_Control_Destroy(self._ctx)
                except Exception:
                    pass
                self._ctx = ctypes.c_void_p()
            self._adl = None
            self._alloc_keepalive.clear()
