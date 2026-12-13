from __future__ import annotations

import ctypes
from ctypes import wintypes
import os
from typing import Callable, Literal

from app.models import CloseProcessesResponse, ProcessInfo

PROCESS_TERMINATE = 0x0001

# Core Windows, shell, AMD driver, Python server, and active IDE processes that must never be terminated.
PROTECTED_PROCESS_NAMES: frozenset[str] = frozenset(
    {
        "system",
        "registry",
        "memory compression",
        "smss.exe",
        "csrss.exe",
        "wininit.exe",
        "winlogon.exe",
        "services.exe",
        "lsass.exe",
        "lsm.exe",
        "svchost.exe",
        "dwm.exe",
        "explorer.exe",
        "fontdrvhost.exe",
        "sihost.exe",
        "taskhostw.exe",
        "ctfmon.exe",
        "runtimebroker.exe",
        "startmenuexperiencehost.exe",
        "searchhost.exe",
        "searchindexer.exe",
        "shellexperiencehost.exe",
        "textinputhost.exe",
        "tabtip.exe",
        "audiodg.exe",
        "spoolsv.exe",
        "WmiPrvSE.exe".lower(),
        "securityhealthservice.exe",
        "securityhealthsystray.exe",
        "msmpeng.exe",
        "nissrv.exe",
        "conhost.exe",
        "taskmgr.exe",
        "amdrsserv.exe",
        "amdrssrcext.exe",
        "radeonsoftware.exe",
        "atiesrxx.exe",
        "atieclxx.exe",
        "antigravity.exe",
        "language_server.exe",
        "language_server_windows_x64.exe",
        "uvicorn.exe",
        "python.exe",
        "pythonw.exe",
        "cmd.exe",
        "powershell.exe",
        "pwsh.exe",
        "ollama.exe",
        "ollama app.exe",
        "ollama_llama_server.exe",
        "docker.exe",
        "docker desktop.exe",
        "com.docker.backend.exe",
        "vmmem",
        "vmmemwsl",
        "wsl.exe",
        "wslservice.exe",
        "postgres.exe",
        "java.exe",
        "javaw.exe",
        "node.exe",
    }
)

# Common non-essential background apps/overlays/updaters users can safely close to reclaim RAM & VRAM.
OPTIONAL_BACKGROUND_HINTS: dict[str, str] = {
    "phoneexperiencehost.exe": "Vincular ao Celular (Windows)",
    "crossdeviceservice.exe": "Serviço Vínculo com Celular",
    "yourphone.exe": "Vincular ao Celular (legado)",
    "pad.console.host.exe": "Power Automate Desktop",
    "pad.automationserver.exe": "Serviço Power Automate",
    "blitz.exe": "Overlay de jogos Blitz",
    "rgbfusion.exe": "Gigabyte RGB Fusion",
    "apcent.exe": "Gigabyte APP Center",
    "onedrive.exe": "Microsoft OneDrive Sync",
    "widgetservice.exe": "Widgets do Windows",
    "widgets.exe": "Painel de Widgets",
    "gamebar.exe": "Xbox Game Bar",
    "gamebarpresencewriter.exe": "Xbox Game Bar Helper",
    "cortana.exe": "Cortana em 2º plano",
    "copilot.exe": "Windows Copilot",
    "steam.exe": "Cliente Steam",
    "steamwebhelper.exe": "Steam Web Helper",
    "epicgameslauncher.exe": "Epic Games Launcher",
    "epicwebhelper.exe": "Epic Web Helper",
    "battle.net.exe": "Battle.net Launcher",
    "riotclientservices.exe": "Riot Client Services",
    "riotclientux.exe": "Riot Client UI",
    "overwolf.exe": "Overlay Overwolf",
    "adobeipcbroker.exe": "Adobe Background Broker",
    "ccxprocess.exe": "Adobe Creative Cloud Helper",
    "creative cloud.exe": "Adobe Creative Cloud",
    "acrotray.exe": "Adobe Acrobat Tray",
    "spotify.exe": "Spotify",
    "teams.exe": "Microsoft Teams",
    "ms-teams.exe": "Microsoft Teams",
}


def classify_process(
    name: str,
    pid: int | None = None,
    protected_pids: set[int] | None = None,
) -> tuple[Literal["optional", "app", "protected"], str, bool]:
    """Classify a running process into optional background, user app, or protected OS core."""
    low = name.strip().lower()
    guard_pids = {os.getpid(), os.getppid()}
    if protected_pids:
        guard_pids.update(protected_pids)

    if pid is not None and (pid <= 4 or pid in guard_pids):
        return ("protected", "Processo essencial / ativo", False)
    if low in PROTECTED_PROCESS_NAMES:
        return ("protected", "Essencial do sistema / ambiente ativo", False)
    if low in OPTIONAL_BACKGROUND_HINTS:
        return ("optional", OPTIONAL_BACKGROUND_HINTS[low], True)
    return ("app", "Aplicativo de usuário", True)


def _win32_terminate_pid(pid: int) -> tuple[bool, str]:
    """Terminate a single user-space Windows process by PID cleanly."""
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    handle = k32.OpenProcess(PROCESS_TERMINATE, False, wintypes.DWORD(pid))
    if not handle:
        err = ctypes.get_last_error()
        return (False, f"Acesso negado ou encerrado (winerr={err})")
    try:
        ok = bool(k32.TerminateProcess(handle, 1))
        if not ok:
            err = ctypes.get_last_error()
            return (False, f"Falha ao encerrar (winerr={err})")
        return (True, "Encerrado")
    finally:
        k32.CloseHandle(handle)


def close_processes_safely(
    target_pids: list[int],
    live_processes: list[ProcessInfo],
    app_name: str | None = None,
    terminator: Callable[[int], tuple[bool, str]] | None = None,
) -> CloseProcessesResponse:
    """Validate targets against protection rules and terminate approved PIDs."""
    by_pid = {p.pid: p for p in live_processes}
    term_fn = terminator or _win32_terminate_pid

    resolved: list[ProcessInfo] = []
    seen: set[int] = set()
    for pid in target_pids:
        proc = by_pid.get(pid)
        if proc and proc.pid not in seen:
            if app_name and proc.name.lower() != app_name.strip().lower():
                continue
            resolved.append(proc)
            seen.add(proc.pid)

    if not resolved and app_name:
        needle = app_name.strip().lower()
        for proc in live_processes:
            if proc.name.lower() == needle and proc.pid not in seen:
                resolved.append(proc)
                seen.add(proc.pid)

    closed_pids: list[int] = []
    closed_names: list[str] = []
    skipped: list[str] = []
    freed_ram_mb = 0.0
    freed_vram_mb = 0.0

    for proc in resolved:
        _cat, reason, can_close = classify_process(proc.name, proc.pid)
        if not can_close:
            skipped.append(f"{proc.name} (PID {proc.pid}): protegido ({reason})")
            continue
        ok, msg = term_fn(proc.pid)
        if ok:
            closed_pids.append(proc.pid)
            if proc.name not in closed_names:
                closed_names.append(proc.name)
            freed_ram_mb += proc.ram_mb
            freed_vram_mb += proc.vram_mb
        else:
            skipped.append(f"{proc.name} (PID {proc.pid}): {msg}")

    if not resolved:
        summary = "Nenhum processo ativo correspondente encontrado."
    elif closed_pids:
        names_label = ", ".join(closed_names)
        summary = (
            f"Encerrado(s) {len(closed_pids)} processo(s) ({names_label}): "
            f"~{round(freed_ram_mb, 1)} MB RAM e ~{round(freed_vram_mb, 1)} MB VRAM liberados."
        )
    else:
        summary = skipped[0] if skipped else "Nenhum processo elegivel para encerramento."

    return CloseProcessesResponse(
        closed_pids=closed_pids,
        closed_names=closed_names,
        skipped=skipped,
        freed_ram_mb=round(freed_ram_mb, 1),
        freed_vram_mb=round(freed_vram_mb, 1),
        message=summary,
    )
