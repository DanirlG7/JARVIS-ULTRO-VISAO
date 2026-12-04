# 03-local-worker/app/queue/poller.py
import os
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import requests

from app.janitor.file_janitor import quarantine_duplicates
from app.software_factory.report_generator import write_ultron_report

BLOCKED_STATES_DURING_TASK = frozenset({"GAMING", "ECO"})
FORBIDDEN_SYSTEM_PATHS = (
    Path("C:/Windows"),
    Path("C:/Program Files"),
    Path("C:/Program Files (x86)"),
    Path("C:/ProgramData"),
)


def _is_forbidden_worker_path(target: Path) -> bool:
    try:
        resolved = target.resolve()
    except OSError:
        return True

    if len(resolved.parts) <= 1:
        return True

    resolved_lower = str(resolved).lower()
    for forbidden in FORBIDDEN_SYSTEM_PATHS:
        forbidden_lower = str(forbidden).lower()
        if resolved_lower == forbidden_lower or resolved_lower.startswith(forbidden_lower + os.sep):
            return True
    return False


def send_heartbeat(
    core_url: str,
    api_key: str,
    node_name: str,
    state: str,
    timeout: float = 5.0,
) -> bool:
    """Envia heartbeat periodico ao nucleo em /api/internal/heartbeat."""
    resp = requests.post(
        f"{core_url.rstrip('/')}/api/internal/heartbeat",
        json={"node": node_name, "state": state},
        headers={"X-API-Key": api_key},
        timeout=timeout,
    )
    return resp.status_code < 400


def heartbeat_loop(
    core_url: str,
    api_key: str,
    node_name: str,
    state_getter: Callable[[], str],
    stop_event: threading.Event | None = None,
    interval_seconds: float = 30.0,
) -> None:
    """Loop de heartbeat a cada 30 segundos (Template 11.9 / ADR-009)."""
    while not (stop_event and stop_event.is_set()):
        try:
            send_heartbeat(core_url, api_key, node_name, state_getter())
        except requests.RequestException:
            pass
        if stop_event is not None:
            if stop_event.wait(interval_seconds):
                break
        else:
            time.sleep(interval_seconds)


def execute_task(task: dict[str, Any], state_getter: Callable[[], str]) -> tuple[str, dict[str, Any]]:
    """Despacha uma tarefa puxada da fila, abortando se o estado virar GAMING ou ECO."""
    current = state_getter()
    if current in BLOCKED_STATES_DURING_TASK:
        return "FAILED", {"aborted": True, "reason": f"STATE_CHANGED_TO_{current}"}

    task_type = str(task.get("task_type") or "").strip().upper()
    payload = task.get("payload") or {}
    if not isinstance(payload, dict):
        return "FAILED", {"error": "INVALID_PAYLOAD"}

    should_abort = lambda: state_getter() in BLOCKED_STATES_DURING_TASK

    try:
        if task_type == "FILE_JANITOR":
            raw_target = payload.get("target_dir")
            if not raw_target:
                return "FAILED", {"error": "MISSING_TARGET_DIR"}
            target = Path(str(raw_target))
            if _is_forbidden_worker_path(target) or not target.exists():
                return "FAILED", {"error": "INVALID_OR_FORBIDDEN_TARGET_DIR"}

            quarantine = Path(str(payload.get("quarantine_dir") or "C:/Ultron_Quarentena"))
            if _is_forbidden_worker_path(quarantine):
                return "FAILED", {"error": "INVALID_OR_FORBIDDEN_QUARANTINE_DIR"}

            dry_run = bool(payload.get("dry_run", True))
            manifest = quarantine_duplicates(
                target=target,
                quarantine=quarantine,
                dry_run=dry_run,
                should_abort=should_abort,
            )
            return "DONE", {
                "dry_run": dry_run,
                "duplicates_count": len(manifest),
                "manifest_path": str(quarantine / "manifest.json"),
            }

        if task_type == "CODE_FACTORY":
            raw_project_dir = payload.get("project_dir")
            project_name = str(payload.get("project_name") or "").strip()
            prompt = str(payload.get("prompt") or "").strip()
            delivered = str(payload.get("delivered") or "").strip()
            next_evolution = str(payload.get("next_evolution") or "").strip()
            if not raw_project_dir or not project_name:
                return "FAILED", {"error": "MISSING_CODE_FACTORY_FIELDS"}

            project_dir = Path(str(raw_project_dir))
            if _is_forbidden_worker_path(project_dir):
                return "FAILED", {"error": "INVALID_OR_FORBIDDEN_PROJECT_DIR"}

            report_path = write_ultron_report(
                project_dir=project_dir,
                project_name=project_name,
                prompt=prompt,
                delivered=delivered,
                next_evolution=next_evolution,
            )
            return "DONE", {"report_path": str(report_path)}

        if task_type == "RAG_INDEX":
            return "FAILED", {"error": "RAG_INDEX_SCHEDULED_FOR_SPRINT_6"}

        return "FAILED", {"error": f"UNKNOWN_TASK_TYPE:{task_type}"}
    except RuntimeError as exc:
        if "ABORTED_BY_GOVERNOR" in str(exc):
            return "FAILED", {"aborted": True, "reason": "ABORTED_BY_GOVERNOR"}
        return "FAILED", {"error": str(exc)}
    except Exception as exc:  # noqa: BLE001 - reporta falha da tarefa sem derrubar o poller
        return "FAILED", {"error": str(exc)}


def poll_once(core_url: str, api_key: str, state_getter: Callable[[], str]) -> bool:
    """Executa um ciclo de polling apenas quando o estado for IDLE (ADR-003)."""
    if state_getter() != "IDLE":
        return False

    base = core_url.rstrip("/")
    headers = {"X-API-Key": api_key}
    resp = requests.get(f"{base}/api/internal/tasks/next", headers=headers, timeout=10)
    if resp.status_code != 200:
        return False

    task = resp.json()
    status, result = execute_task(task, state_getter)
    requests.post(
        f"{base}/api/internal/tasks/{task['id']}/done",
        json={"status": status, "result": result},
        headers=headers,
        timeout=10,
    )
    return True


def poller_loop(
    core_url: str,
    api_key: str,
    state_getter: Callable[[], str],
    stop_event: threading.Event | None = None,
    interval_seconds: float = 20.0,
) -> None:
    """Busca tarefas pesadas apenas quando o PC esta ocioso (IDLE)."""
    while not (stop_event and stop_event.is_set()):
        try:
            poll_once(core_url, api_key, state_getter)
        except requests.RequestException:
            pass
        if stop_event is not None:
            if stop_event.wait(interval_seconds):
                break
        else:
            time.sleep(interval_seconds)
