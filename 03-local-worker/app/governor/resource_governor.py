# 03-local-worker/app/governor/resource_governor.py
import ctypes
import os
import subprocess
import threading
import time

import psutil
import requests

OLLAMA = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
GAMES = {
    n.strip().lower()
    for n in os.getenv(
        "GAME_EXES",
        "cs2.exe,grb.exe,grb_vulkan.exe,bf2042.exe,gta5.exe,valorant.exe",
    ).split(",")
    if n.strip()
}
IDES = {"idea64.exe", "code.exe", "eclipse.exe"}
STATE = {"current": "ACTIVE"}


class LASTINPUTINFO(ctypes.Structure):
    _fields_ = [("cbSize", ctypes.c_uint), ("dwTime", ctypes.c_uint)]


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
    """Detecta estado atual do hardware conforme politica do Guia Mestre / ADR-001."""
    names: set[str] = set()
    for proc in psutil.process_iter(["name"]):
        try:
            proc_name = proc.info.get("name")
            if proc_name:
                names.add(proc_name.lower())
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue

    if names & GAMES:
        return "GAMING"

    idle = idle_seconds()
    if idle > 900:
        return "ECO" if 1 <= time.localtime().tm_hour < 6 else "IDLE"

    if names & IDES:
        return "WORK"

    return "ACTIVE"


def main(stop_event: threading.Event | None = None) -> None:
    """Loop continuo do governador (reavaliacao a cada 5 segundos)."""
    last: str | None = None
    while not (stop_event and stop_event.is_set()):
        state = detect_state()
        if state != last:
            if state in ("GAMING", "ECO"):
                unload_all_models()
            last = state
        STATE["current"] = state
        if stop_event is not None:
            if stop_event.wait(5):
                break
        else:
            time.sleep(5)


if __name__ == "__main__":
    main()
