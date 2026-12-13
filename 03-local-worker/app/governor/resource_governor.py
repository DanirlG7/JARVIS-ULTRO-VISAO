# 03-local-worker/app/governor/resource_governor.py
import ctypes
import os
import subprocess
import threading
import time
from ctypes import wintypes

import psutil
import requests

OLLAMA = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
DEFAULT_GAME_EXES = (
    "cs2.exe,grb.exe,grb_vulkan.exe,grw.exe,ghostrecon.exe,upc.exe,ubisoftconnect.exe,"
    "bf2042.exe,gta5.exe,valorant.exe,cod.exe,r5apex.exe,eldenring.exe,cyberpunk2077.exe,rdr2.exe"
)
GAMES = {
    n.strip().lower()
    for n in os.getenv("GAME_EXES", DEFAULT_GAME_EXES).split(",")
    if n.strip()
}
IDES = {"idea64.exe", "code.exe", "eclipse.exe", "antigravity.exe", "cursor.exe"}
FULLSCREEN_IGNORED_EXES = frozenset(
    {
        "explorer.exe",
        "shellexperiencehost.exe",
        "searchhost.exe",
        "applicationframehost.exe",
        "lockapp.exe",
        "chrome.exe",
        "msedge.exe",
        "firefox.exe",
        "brave.exe",
        "opera.exe",
        "code.exe",
        "antigravity.exe",
        "cursor.exe",
        "idea64.exe",
        "windowsterminal.exe",
        "powershell.exe",
        "pwsh.exe",
        "cmd.exe",
    }
)
STATE = {"current": "ACTIVE"}
RUNTIME_METRICS: dict[str, object] = {
    "free_ram_mb": 0.0,
    "low_ram_guard": False,
    "cooldown_remaining_s": 0.0,
}

_GAME_LAST_SEEN_MONOTONIC: float | None = None


class LASTINPUTINFO(ctypes.Structure):
    _fields_ = [("cbSize", ctypes.c_uint), ("dwTime", ctypes.c_uint)]


class MONITORINFO(ctypes.Structure):
    _fields_ = [
        ("cbSize", wintypes.DWORD),
        ("rcMonitor", wintypes.RECT),
        ("rcWork", wintypes.RECT),
        ("dwFlags", wintypes.DWORD),
    ]


def _get_float_env(name: str, default: float) -> float:
    raw = os.getenv(name)
    if not raw:
        return default
    try:
        val = float(raw)
        return val if val >= 0 else default
    except ValueError:
        return default


def available_ram_mb() -> float:
    """Retorna RAM disponivel no Windows em MB."""
    try:
        return round(psutil.virtual_memory().available / (1024.0 * 1024.0), 1)
    except Exception:  # noqa: BLE001
        return 4096.0


def low_ram_threshold_mb() -> float:
    return _get_float_env("WORKER_LOW_RAM_MB", 1800.0)


def is_low_ram() -> bool:
    """Indica pressao de RAM (< WORKER_LOW_RAM_MB livres) para adiar tarefas pesadas de fundo."""
    free_mb = available_ram_mb()
    threshold = low_ram_threshold_mb()
    low = threshold > 0 and free_mb < threshold
    RUNTIME_METRICS["free_ram_mb"] = free_mb
    RUNTIME_METRICS["low_ram_guard"] = low
    return low


def idle_seconds() -> float:
    """Retorna segundos desde a ultima entrada de teclado/mouse via Win32 API."""
    if not hasattr(ctypes, "windll"):
        return 0.0
    lii = LASTINPUTINFO()
    lii.cbSize = ctypes.sizeof(lii)
    if ctypes.windll.user32.GetLastInputInfo(ctypes.byref(lii)):
        elapsed_ms = (ctypes.windll.kernel32.GetTickCount() - lii.dwTime) & 0xFFFFFFFF
        return elapsed_ms / 1000.0
    return 0.0


def is_fullscreen_game_active() -> bool:
    """Detecta aplicacao pesada em tela cheia exclusiva/borderless (exclui navegadores/IDEs/shell)."""
    if os.getenv("GAME_DETECT_FULLSCREEN", "1").strip().lower() in ("0", "false", "no"):
        return False
    if os.name != "nt" or not hasattr(ctypes, "windll"):
        return False
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return False

        rect = wintypes.RECT()
        if not user32.GetWindowRect(hwnd, ctypes.byref(rect)):
            return False
        width = rect.right - rect.left
        height = rect.bottom - rect.top
        if width < 800 or height < 600:
            return False

        hmon = user32.MonitorFromWindow(hwnd, 2)
        if not hmon:
            return False
        minfo = MONITORINFO()
        minfo.cbSize = ctypes.sizeof(MONITORINFO)
        if not user32.GetMonitorInfoW(hmon, ctypes.byref(minfo)):
            return False

        mon = minfo.rcMonitor
        mon_w = mon.right - mon.left
        mon_h = mon.bottom - mon.top
        if width < mon_w - 4 or height < mon_h - 4:
            return False

        pid = ctypes.c_ulong(0)
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if not pid.value:
            return False
        proc_name = psutil.Process(pid.value).name().lower()
        if not proc_name or proc_name in FULLSCREEN_IGNORED_EXES:
            return False
        return True
    except (OSError, psutil.Error, ValueError):
        return False


def _is_embedding_model(model_name: str) -> bool:
    return "embed" in model_name.lower()


def _stop_model_cli(model_name: str) -> None:
    """Fallback via CLI `ollama stop` quando o unload HTTP falhar (ADR-010)."""
    try:
        subprocess.run(
            ["ollama", "stop", model_name],
            timeout=3,
            check=False,
            capture_output=True,
        )
    except (OSError, subprocess.SubprocessError):
        pass


def unload_all_models() -> None:
    """Descarrega da VRAM modelos generativos e de embedding carregados no Ollama (ADR-010)."""
    ollama_url = os.getenv("OLLAMA_URL", OLLAMA).rstrip("/")
    try:
        loaded = requests.get(f"{ollama_url}/api/ps", timeout=2).json().get("models", [])
    except (requests.RequestException, ValueError):
        return

    for model_info in loaded:
        name = (model_info.get("name") or model_info.get("model") or "").strip()
        if not name:
            continue

        if _is_embedding_model(name):
            try:
                resp = requests.post(
                    f"{ollama_url}/api/embed",
                    json={"model": name, "input": "unload", "keep_alive": 0},
                    timeout=3,
                )
                if resp.status_code >= 400:
                    _stop_model_cli(name)
            except requests.RequestException:
                _stop_model_cli(name)
            continue

        try:
            resp = requests.post(
                f"{ollama_url}/api/generate",
                json={"model": name, "keep_alive": 0},
                timeout=3,
            )
            if resp.status_code == 400:
                embed_resp = requests.post(
                    f"{ollama_url}/api/embed",
                    json={"model": name, "input": "unload", "keep_alive": 0},
                    timeout=3,
                )
                if embed_resp.status_code >= 400:
                    _stop_model_cli(name)
            elif resp.status_code >= 400:
                _stop_model_cli(name)
        except requests.RequestException:
            _stop_model_cli(name)


def detect_state() -> str:
    """Detecta estado atual do hardware conforme politica do Guia Mestre / ADR-001 / ADR-020."""
    names: set[str] = set()
    for proc in psutil.process_iter(["name"]):
        try:
            proc_name = proc.info.get("name")
            if proc_name:
                names.add(proc_name.lower())
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue

    if (names & GAMES) or is_fullscreen_game_active():
        return "GAMING"

    idle = idle_seconds()
    if idle > 900:
        return "ECO" if 1 <= time.localtime().tm_hour < 6 else "IDLE"

    if names & IDES:
        return "WORK"

    return "ACTIVE"


def evaluate_state_with_cooldown(now_monotonic: float | None = None) -> str:
    """Aplica histerese pos-jogo (cooldown padrao 45s) e atualiza telemetria de RAM."""
    global _GAME_LAST_SEEN_MONOTONIC
    now = time.monotonic() if now_monotonic is None else now_monotonic
    cooldown_seconds = _get_float_env("GAME_COOLDOWN_SECONDS", 45.0)
    raw_state = detect_state()
    is_low_ram()

    if raw_state == "GAMING":
        _GAME_LAST_SEEN_MONOTONIC = now
        RUNTIME_METRICS["cooldown_remaining_s"] = 0.0
        return "GAMING"

    if _GAME_LAST_SEEN_MONOTONIC is not None and cooldown_seconds > 0:
        elapsed = now - _GAME_LAST_SEEN_MONOTONIC
        if elapsed < cooldown_seconds:
            RUNTIME_METRICS["cooldown_remaining_s"] = round(cooldown_seconds - elapsed, 1)
            return "GAMING"

    _GAME_LAST_SEEN_MONOTONIC = None
    RUNTIME_METRICS["cooldown_remaining_s"] = 0.0
    return raw_state


def get_runtime_metrics() -> dict[str, object]:
    is_low_ram()
    return {
        "state": STATE["current"],
        "free_ram_mb": RUNTIME_METRICS["free_ram_mb"],
        "low_ram_guard": RUNTIME_METRICS["low_ram_guard"],
        "cooldown_remaining_s": RUNTIME_METRICS["cooldown_remaining_s"],
    }


def main(stop_event: threading.Event | None = None) -> None:
    """Loop continuo adaptativo do governador (padrao 2s)."""
    global _GAME_LAST_SEEN_MONOTONIC
    _GAME_LAST_SEEN_MONOTONIC = None
    last: str | None = None
    while not (stop_event and stop_event.is_set()):
        poll_interval = max(1.0, _get_float_env("GOVERNOR_POLL_SECONDS", 2.0))
        state = evaluate_state_with_cooldown()
        if state != last:
            if state in ("GAMING", "ECO"):
                unload_all_models()
            last = state
        STATE["current"] = state
        if stop_event is not None:
            if stop_event.wait(poll_interval):
                break
        else:
            time.sleep(poll_interval)


if __name__ == "__main__":
    main()
