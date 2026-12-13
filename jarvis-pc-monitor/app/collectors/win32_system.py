from __future__ import annotations

import ctypes
from ctypes import wintypes
import os
import re
import subprocess
import threading
import time
from typing import Literal

try:
    import winreg
except ImportError:  # pragma: no cover - non-Windows
    winreg = None  # type: ignore[assignment]

from app.models import (
    CpuMetrics,
    DiskMetrics,
    FilteredProcessItem,
    MemoryMetrics,
    PowerPlanInfo,
    ProcessInfo,
)
from app.process_actions import classify_process

TH32CS_SNAPPROCESS = 0x00000002
PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
DRIVE_FIXED = 3
PROCESSOR_INFORMATION_LEVEL = 11
PDH_FMT_LARGE = 0x00000400
GUID_PATTERN = re.compile(r"([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\s*\(([^)]+)\)")
GPU_PID_PATTERN = re.compile(r"pid_(\d+)_")


class _FILETIME(ctypes.Structure):
    _fields_ = [("dwLowDateTime", wintypes.DWORD), ("dwHighDateTime", wintypes.DWORD)]


class _MEMORYSTATUSEX(ctypes.Structure):
    _fields_ = [
        ("dwLength", wintypes.DWORD),
        ("dwMemoryLoad", wintypes.DWORD),
        ("ullTotalPhys", ctypes.c_uint64),
        ("ullAvailPhys", ctypes.c_uint64),
        ("ullTotalPageFile", ctypes.c_uint64),
        ("ullAvailPageFile", ctypes.c_uint64),
        ("ullTotalVirtual", ctypes.c_uint64),
        ("ullAvailVirtual", ctypes.c_uint64),
        ("ullAvailExtendedVirtual", ctypes.c_uint64),
    ]


class _PROCESSOR_POWER_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("Number", ctypes.c_ulong),
        ("MaxMhz", ctypes.c_ulong),
        ("CurrentMhz", ctypes.c_ulong),
        ("MhzLimit", ctypes.c_ulong),
        ("MaxIdleState", ctypes.c_ulong),
        ("CurrentIdleState", ctypes.c_ulong),
    ]


class _PROCESSENTRY32W(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.POINTER(ctypes.c_ulong)),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", ctypes.c_long),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", wintypes.WCHAR * 260),
    ]


class _PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", wintypes.DWORD),
        ("PageFaultCount", wintypes.DWORD),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


class _PDH_FMT_COUNTERVALUE_ITEM_LARGE(ctypes.Structure):
    _fields_ = [
        ("szName", ctypes.c_wchar_p),
        ("CStatus", wintypes.DWORD),
        ("largeValue", ctypes.c_longlong),
    ]


def parse_gpu_memory_counters(raw_items: list[tuple[str, int]]) -> dict[int, float]:
    """Sum Windows PDH GPU Process Memory instance bytes per PID into MB."""
    by_pid: dict[int, float] = {}
    for instance_name, value_bytes in raw_items:
        if not instance_name or value_bytes <= 0:
            continue
        match = GPU_PID_PATTERN.match(instance_name)
        if not match:
            continue
        pid = int(match.group(1))
        by_pid[pid] = round(by_pid.get(pid, 0.0) + value_bytes / (1024**2), 1)
    return by_pid


def filter_and_group_processes(
    processes: list[ProcessInfo],
    resource: Literal["all", "ram", "vram", "optional"] = "all",
    sort_by: Literal["ram", "vram", "cpu", "total"] = "ram",
    query: str = "",
    min_mb: float = 0.0,
    group_by_app: bool = True,
) -> list[FilteredProcessItem]:
    """Filter, classify, optionally group by application name, and sort RAM/VRAM usage."""
    items: list[FilteredProcessItem]
    if group_by_app:
        grouped: dict[str, FilteredProcessItem] = {}
        for proc in processes:
            key = proc.name.lower()
            entry = grouped.get(key)
            if entry is None:
                grouped[key] = FilteredProcessItem(
                    key=key,
                    name=proc.name,
                    pids=[proc.pid],
                    process_count=1,
                    ram_mb=round(proc.ram_mb, 1),
                    vram_mb=round(proc.vram_mb, 1),
                    vram_shared_mb=round(proc.vram_shared_mb, 1),
                    cpu_pct=round(proc.cpu_pct, 1),
                )
            else:
                entry.pids.append(proc.pid)
                entry.process_count += 1
                entry.ram_mb = round(entry.ram_mb + proc.ram_mb, 1)
                entry.vram_mb = round(entry.vram_mb + proc.vram_mb, 1)
                entry.vram_shared_mb = round(entry.vram_shared_mb + proc.vram_shared_mb, 1)
                entry.cpu_pct = round(entry.cpu_pct + proc.cpu_pct, 1)
        items = list(grouped.values())
    else:
        items = [
            FilteredProcessItem(
                key=f"{proc.name.lower()}#{proc.pid}",
                name=proc.name,
                pids=[proc.pid],
                process_count=1,
                ram_mb=round(proc.ram_mb, 1),
                vram_mb=round(proc.vram_mb, 1),
                vram_shared_mb=round(proc.vram_shared_mb, 1),
                cpu_pct=round(proc.cpu_pct, 1),
            )
            for proc in processes
        ]

    for item in items:
        has_protected_pid = any(not classify_process(item.name, pid)[2] for pid in item.pids)
        cat, reason, can_close = classify_process(item.name, item.pids[0] if len(item.pids) == 1 else None)
        if has_protected_pid:
            item.category = "protected"
            item.category_reason = "Contem processo essencial / ativo"
            item.can_close = False
        else:
            item.category = cat
            item.category_reason = reason
            item.can_close = can_close

    needle = query.strip().lower()
    filtered: list[FilteredProcessItem] = []
    for item in items:
        if needle:
            pid_match = any(needle in str(pid) for pid in item.pids)
            if needle not in item.name.lower() and not pid_match:
                continue
        if resource == "optional":
            if item.category != "optional":
                continue
            if min_mb > 0 and item.ram_mb < min_mb and item.vram_mb < min_mb:
                continue
        elif resource == "vram":
            if (item.vram_mb + item.vram_shared_mb) <= 0:
                continue
            if min_mb > 0 and item.vram_mb < min_mb:
                continue
        elif resource == "ram":
            if item.ram_mb <= 0 or (min_mb > 0 and item.ram_mb < min_mb):
                continue
        else:
            if min_mb > 0 and item.ram_mb < min_mb and item.vram_mb < min_mb:
                continue
        filtered.append(item)

    sort_keys = {
        "ram": lambda x: (x.ram_mb, x.vram_mb, x.cpu_pct),
        "vram": lambda x: (x.vram_mb, x.vram_shared_mb, x.ram_mb),
        "cpu": lambda x: (x.cpu_pct, x.ram_mb, x.vram_mb),
        "total": lambda x: (x.ram_mb + x.vram_mb, x.cpu_pct),
    }
    filtered.sort(key=sort_keys[sort_by], reverse=True)
    return filtered


def _ft_to_int(ft: _FILETIME) -> int:
    return (ft.dwHighDateTime << 32) | ft.dwLowDateTime


def _read_cpu_name() -> str:
    if winreg is None:
        return "CPU"
    try:
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"HARDWARE\DESCRIPTION\System\CentralProcessor\0") as key:
            val, _ = winreg.QueryValueEx(key, "ProcessorNameString")
            return str(val).strip()
    except OSError:
        return "CPU"


def _decode_console(raw: bytes) -> str:
    """Decode Windows console bytes safely across UTF-8, cp850, and cp1252."""
    for enc in ("utf-8", "cp850", "cp1252"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="replace")


def parse_power_plans(active_out: str, list_out: str) -> PowerPlanInfo:
    """Parse powercfg /getactivescheme and /list outputs cleanly across locales."""
    active_match = GUID_PATTERN.search(active_out)
    active_guid = active_match.group(1) if active_match else ""
    active_name = active_match.group(2).strip() if active_match else "Desconhecido"

    plans: list[dict[str, str]] = []
    for match in GUID_PATTERN.finditer(list_out):
        plans.append({"guid": match.group(1), "name": match.group(2).strip()})

    return PowerPlanInfo(guid=active_guid, name=active_name, available_plans=plans)


class Win32SystemCollector:
    """Reads CPU usage/clocks, RAM, fixed disks, top processes, and power plan via Win32 APIs."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cpu_name = _read_cpu_name()
        self._logical_cores = os.cpu_count() or 1
        self._k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        self._psapi = ctypes.WinDLL("psapi", use_last_error=True)
        self._powr = ctypes.WinDLL("powrprof", use_last_error=True)
        self._pdh = self._load_pdh()
        self._prev_sys_times: tuple[int, int, int] | None = None
        self._prev_proc_times: dict[int, tuple[int, float]] = {}
        self._cached_power_plan: tuple[float, PowerPlanInfo] | None = None

    @staticmethod
    def _load_pdh():
        try:
            pdh = ctypes.WinDLL("pdh", use_last_error=True)
            pdh.PdhOpenQueryW.argtypes = [ctypes.c_wchar_p, ctypes.c_void_p, ctypes.POINTER(ctypes.c_void_p)]
            pdh.PdhOpenQueryW.restype = wintypes.LONG
            pdh.PdhAddEnglishCounterW.argtypes = [
                ctypes.c_void_p,
                ctypes.c_wchar_p,
                ctypes.c_void_p,
                ctypes.POINTER(ctypes.c_void_p),
            ]
            pdh.PdhAddEnglishCounterW.restype = wintypes.LONG
            pdh.PdhCollectQueryData.argtypes = [ctypes.c_void_p]
            pdh.PdhCollectQueryData.restype = wintypes.LONG
            pdh.PdhGetFormattedCounterArrayW.argtypes = [
                ctypes.c_void_p,
                wintypes.DWORD,
                ctypes.POINTER(wintypes.DWORD),
                ctypes.POINTER(wintypes.DWORD),
                ctypes.c_void_p,
            ]
            pdh.PdhGetFormattedCounterArrayW.restype = wintypes.LONG
            pdh.PdhCloseQuery.argtypes = [ctypes.c_void_p]
            pdh.PdhCloseQuery.restype = wintypes.LONG
            return pdh
        except Exception:
            return None

    def _read_pdh_counter_mb(self, counter_handle: ctypes.c_void_p) -> dict[int, float]:
        if self._pdh is None or not counter_handle:
            return {}
        buf_size = wintypes.DWORD(0)
        item_count = wintypes.DWORD(0)
        self._pdh.PdhGetFormattedCounterArrayW(
            counter_handle,
            PDH_FMT_LARGE,
            ctypes.byref(buf_size),
            ctypes.byref(item_count),
            None,
        )
        if buf_size.value == 0:
            return {}
        buf = (ctypes.c_byte * buf_size.value)()
        rc = self._pdh.PdhGetFormattedCounterArrayW(
            counter_handle,
            PDH_FMT_LARGE,
            ctypes.byref(buf_size),
            ctypes.byref(item_count),
            ctypes.byref(buf),
        )
        if rc != 0:
            return {}
        items = ctypes.cast(buf, ctypes.POINTER(_PDH_FMT_COUNTERVALUE_ITEM_LARGE))
        raw = [(items[i].szName or "", int(items[i].largeValue)) for i in range(item_count.value)]
        return parse_gpu_memory_counters(raw)

    def read_gpu_process_memory(self) -> tuple[dict[int, float], dict[int, float]]:
        """Read per-PID Dedicated and Shared GPU memory (MB) via Windows PDH counters."""
        if self._pdh is None:
            return {}, {}
        query = ctypes.c_void_p()
        c_ded = ctypes.c_void_p()
        c_shr = ctypes.c_void_p()
        try:
            if self._pdh.PdhOpenQueryW(None, 0, ctypes.byref(query)) != 0:
                return {}, {}
            rc_ded = self._pdh.PdhAddEnglishCounterW(
                query,
                r"\GPU Process Memory(*)\Dedicated Usage",
                0,
                ctypes.byref(c_ded),
            )
            rc_shr = self._pdh.PdhAddEnglishCounterW(
                query,
                r"\GPU Process Memory(*)\Shared Usage",
                0,
                ctypes.byref(c_shr),
            )
            if rc_ded != 0 and rc_shr != 0:
                return {}, {}
            if self._pdh.PdhCollectQueryData(query) != 0:
                return {}, {}
            ded_map = self._read_pdh_counter_mb(c_ded) if rc_ded == 0 else {}
            shr_map = self._read_pdh_counter_mb(c_shr) if rc_shr == 0 else {}
            return ded_map, shr_map
        except Exception:
            return {}, {}
        finally:
            if query:
                try:
                    self._pdh.PdhCloseQuery(query)
                except Exception:
                    pass

    def _sample_system_times(self) -> tuple[int, int, int]:
        idle, kern, user = _FILETIME(), _FILETIME(), _FILETIME()
        self._k32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kern), ctypes.byref(user))
        return _ft_to_int(idle), _ft_to_int(kern), _ft_to_int(user)

    def read_cpu(self) -> CpuMetrics:
        """Compute total CPU utilization (%) and current/max frequency (MHz)."""
        now_times = self._sample_system_times()
        if self._prev_sys_times is None:
            self._prev_sys_times = now_times
            time.sleep(0.12)
            now_times = self._sample_system_times()

        idle_d = now_times[0] - self._prev_sys_times[0]
        total_d = (now_times[1] - self._prev_sys_times[1]) + (now_times[2] - self._prev_sys_times[2])
        self._prev_sys_times = now_times

        util = round(max(0.0, min(100.0, 100.0 * (1.0 - idle_d / total_d))), 1) if total_d > 0 else 0.0

        current_mhz: int | None = None
        max_mhz: int | None = None
        pinfo = (_PROCESSOR_POWER_INFORMATION * self._logical_cores)()
        rc = self._powr.CallNtPowerInformation(PROCESSOR_INFORMATION_LEVEL, None, 0, pinfo, ctypes.sizeof(pinfo))
        if rc == 0 and self._logical_cores > 0:
            current_mhz = int(sum(int(p.CurrentMhz) for p in pinfo) / self._logical_cores)
            max_mhz = int(pinfo[0].MaxMhz)

        return CpuMetrics(
            name=self._cpu_name,
            logical_cores=self._logical_cores,
            utilization_pct=util,
            current_mhz=current_mhz,
            max_mhz=max_mhz,
        )

    def read_memory(self) -> MemoryMetrics:
        """Read physical memory utilization in GB and %."""
        mem = _MEMORYSTATUSEX()
        mem.dwLength = ctypes.sizeof(_MEMORYSTATUSEX)
        self._k32.GlobalMemoryStatusEx(ctypes.byref(mem))
        total_gb = mem.ullTotalPhys / (1024**3)
        avail_gb = mem.ullAvailPhys / (1024**3)
        used_gb = max(0.0, total_gb - avail_gb)
        return MemoryMetrics(
            total_gb=round(total_gb, 2),
            used_gb=round(used_gb, 2),
            available_gb=round(avail_gb, 2),
            percent=round(float(mem.dwMemoryLoad), 1),
        )

    def read_disks(self) -> list[DiskMetrics]:
        """List fixed logical drives and their capacity stats."""
        buf = ctypes.create_unicode_buffer(512)
        length = self._k32.GetLogicalDriveStringsW(len(buf), buf)
        if length == 0:
            return []

        raw = buf.value
        # GetLogicalDriveStringsW returns NUL-separated strings ending in double NUL
        drives = [d for d in ctypes.wstring_at(ctypes.addressof(buf), length).split("\x00") if d]
        disks: list[DiskMetrics] = []
        for drive in drives:
            if self._k32.GetDriveTypeW(drive) != DRIVE_FIXED:
                continue
            free_avail = ctypes.c_uint64()
            total_b = ctypes.c_uint64()
            free_b = ctypes.c_uint64()
            if not self._k32.GetDiskFreeSpaceExW(drive, ctypes.byref(free_avail), ctypes.byref(total_b), ctypes.byref(free_b)):
                continue
            if total_b.value == 0:
                continue
            total_gb = total_b.value / (1024**3)
            free_gb = free_b.value / (1024**3)
            used_gb = max(0.0, total_gb - free_gb)
            disks.append(
                DiskMetrics(
                    mount=drive.rstrip("\\"),
                    total_gb=round(total_gb, 1),
                    used_gb=round(used_gb, 1),
                    free_gb=round(free_gb, 1),
                    percent=round((used_gb / total_gb) * 100.0, 1),
                )
            )
        return disks

    def read_top_processes(self, limit: int = 120) -> list[ProcessInfo]:
        """Collect processes covering top CPU, RAM, and VRAM consumers."""
        vram_ded_map, vram_shr_map = self.read_gpu_process_memory()
        snap = self._k32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
        if snap == wintypes.HANDLE(-1).value:
            return []

        now_mono = time.monotonic()
        next_proc_times: dict[int, tuple[int, float]] = {}
        results: list[ProcessInfo] = []

        pe = _PROCESSENTRY32W()
        pe.dwSize = ctypes.sizeof(_PROCESSENTRY32W)

        try:
            ok = self._k32.Process32FirstW(snap, ctypes.byref(pe))
            while ok:
                pid = int(pe.th32ProcessID)
                name = str(pe.szExeFile)
                vram_mb = round(vram_ded_map.get(pid, 0.0), 1)
                vram_shared_mb = round(vram_shr_map.get(pid, 0.0), 1)
                if pid > 4:
                    ram_mb = 0.0
                    cpu_pct = 0.0
                    handle = self._k32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
                    if handle:
                        try:
                            pmc = _PROCESS_MEMORY_COUNTERS()
                            pmc.cb = ctypes.sizeof(_PROCESS_MEMORY_COUNTERS)
                            if self._psapi.GetProcessMemoryInfo(handle, ctypes.byref(pmc), pmc.cb):
                                ram_mb = round(pmc.WorkingSetSize / (1024**2), 1)

                            ct, et, kt, ut = _FILETIME(), _FILETIME(), _FILETIME(), _FILETIME()
                            if self._k32.GetProcessTimes(handle, ctypes.byref(ct), ctypes.byref(et), ctypes.byref(kt), ctypes.byref(ut)):
                                total_cpu_100ns = _ft_to_int(kt) + _ft_to_int(ut)
                                next_proc_times[pid] = (total_cpu_100ns, now_mono)
                                prev = self._prev_proc_times.get(pid)
                                if prev is not None:
                                    dt = now_mono - prev[1]
                                    if dt > 0.05:
                                        cpu_sec = (total_cpu_100ns - prev[0]) / 10_000_000.0
                                        cpu_pct = round(max(0.0, min(100.0, (cpu_sec / (dt * self._logical_cores)) * 100.0)), 1)
                        finally:
                            self._k32.CloseHandle(handle)

                    if ram_mb > 0 or cpu_pct > 0 or vram_mb > 0 or vram_shared_mb > 0:
                        results.append(
                            ProcessInfo(
                                pid=pid,
                                name=name,
                                ram_mb=ram_mb,
                                cpu_pct=cpu_pct,
                                vram_mb=vram_mb,
                                vram_shared_mb=vram_shared_mb,
                            )
                        )
                ok = self._k32.Process32NextW(snap, ctypes.byref(pe))
        finally:
            self._k32.CloseHandle(snap)

        self._prev_proc_times = next_proc_times

        # Keep union of top CPU, RAM, and VRAM consumers while preserving CPU-first ordering for watcher alerts.
        top_by_cpu = sorted(results, key=lambda p: (p.cpu_pct, p.ram_mb, p.vram_mb), reverse=True)[:45]
        top_by_ram = sorted(results, key=lambda p: (p.ram_mb, p.vram_mb), reverse=True)[:65]
        top_by_vram = sorted(results, key=lambda p: (p.vram_mb, p.vram_shared_mb, p.ram_mb), reverse=True)[:45]
        merged: dict[int, ProcessInfo] = {}
        for item in top_by_cpu + top_by_ram + top_by_vram:
            merged[item.pid] = item

        ordered = sorted(merged.values(), key=lambda p: (p.cpu_pct, p.ram_mb, p.vram_mb), reverse=True)
        return ordered[:limit]

    def read_power_plan(self, force_refresh: bool = False) -> PowerPlanInfo:
        """Query Windows active and available power plans (cached for 10s)."""
        now = time.monotonic()
        if not force_refresh and self._cached_power_plan is not None:
            ts, cached = self._cached_power_plan
            if now - ts < 10.0:
                return cached

        try:
            active_proc = subprocess.run(
                ["powercfg", "/getactivescheme"],
                capture_output=True,
                timeout=3,
                creationflags=0x08000000,
            )
            list_proc = subprocess.run(
                ["powercfg", "/list"],
                capture_output=True,
                timeout=3,
                creationflags=0x08000000,
            )
            info = parse_power_plans(_decode_console(active_proc.stdout), _decode_console(list_proc.stdout))
        except Exception:
            info = PowerPlanInfo(guid="", name="Indisponivel")

        self._cached_power_plan = (now, info)
        return info

    def read_uptime_seconds(self) -> int:
        """Return OS uptime in seconds."""
        self._k32.GetTickCount64.restype = ctypes.c_uint64
        return int(self._k32.GetTickCount64() // 1000)

    def read_all(self, force_power_refresh: bool = False) -> dict:
        """Collect all OS-level telemetry under lock to keep delta states consistent."""
        with self._lock:
            return {
                "uptime_seconds": self.read_uptime_seconds(),
                "cpu": self.read_cpu(),
                "memory": self.read_memory(),
                "disks": self.read_disks(),
                "top_processes": self.read_top_processes(),
                "power_plan": self.read_power_plan(force_refresh=force_power_refresh),
            }
