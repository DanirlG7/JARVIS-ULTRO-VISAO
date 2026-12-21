# 03-local-worker/app/queue/poller.py
import os
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import requests

from app.governor import resource_governor as gov
from app.janitor.file_janitor import quarantine_duplicates
from app.obsidian_bridge import AUTO_SYNC_WATCHER
from app.rag_indexer import index_all_obsidian_vaults, index_knowledge_directory
from app.security_paths import (
    FORBIDDEN_SYSTEM_PATHS,
    is_forbidden_system_path,
    parse_allowed_roots,
    validate_allowed_path,
)
from app.software_factory.report_generator import run_code_factory_task

BLOCKED_STATES_DURING_TASK = frozenset({"GAMING", "ECO"})


def _is_forbidden_worker_path(target: Path) -> bool:
    return is_forbidden_system_path(target)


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


def execute_task(
    task: dict[str, Any],
    state_getter: Callable[[], str],
    *,
    allowed_roots: list[Path] | None = None,
    core_url: str | None = None,
    api_key: str | None = None,
    ollama_url: str | None = None,
) -> tuple[str, dict[str, Any]]:
    """Despacha tarefa da fila respeitando WORKER_ALLOWED_ROOTS e devolvendo REQUEUE em GAMING/ECO."""
    current = state_getter()
    if current in BLOCKED_STATES_DURING_TASK:
        return "REQUEUE", {"aborted": True, "reason": f"STATE_CHANGED_TO_{current}"}

    task_type = str(task.get("task_type") or "").strip().upper()
    payload = task.get("payload") or {}
    if not isinstance(payload, dict):
        return "FAILED", {"error": "INVALID_PAYLOAD"}

    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    resolved_core_url = core_url or os.getenv("CLOUD_CORE_URL", "http://127.0.0.1:8080").strip()
    resolved_api_key = api_key or os.getenv("WORKER_API_KEY", "").strip()
    resolved_ollama_url = ollama_url or os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").strip()
    should_abort = lambda: state_getter() in BLOCKED_STATES_DURING_TASK

    try:
        if task_type == "FILE_JANITOR":
            raw_target = payload.get("target_dir")
            if not raw_target:
                return "FAILED", {"error": "MISSING_TARGET_DIR"}
            try:
                target = validate_allowed_path(str(raw_target), roots, must_exist=True, expect_dir=True)
            except (PermissionError, FileNotFoundError, NotADirectoryError, ValueError) as exc:
                return "FAILED", {"error": "INVALID_OR_FORBIDDEN_TARGET_DIR", "detail": str(exc)}

            raw_quarantine = str(payload.get("quarantine_dir") or (target / "_Ultron_Quarentena"))
            try:
                quarantine = validate_allowed_path(raw_quarantine, roots)
            except (PermissionError, ValueError) as exc:
                return "FAILED", {"error": "INVALID_OR_FORBIDDEN_QUARANTINE_DIR", "detail": str(exc)}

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
            raw_project_dir = payload.get("project_dir") or payload.get("target_dir")
            project_name = str(payload.get("project_name") or "").strip()
            prompt = str(payload.get("prompt") or "").strip()
            delivered = str(payload.get("delivered") or "").strip()
            next_evolution = str(payload.get("next_evolution") or "").strip()
            use_ollama = bool(payload.get("use_ollama", False))
            if not raw_project_dir or not project_name:
                return "FAILED", {"error": "MISSING_CODE_FACTORY_FIELDS"}
            if not prompt:
                prompt = f"Auditoria tecnica e relatorio Mark I -> Mark II do projeto {project_name}."

            try:
                project_dir = validate_allowed_path(str(raw_project_dir), roots)
            except (PermissionError, ValueError) as exc:
                return "FAILED", {"error": "INVALID_OR_FORBIDDEN_PROJECT_DIR", "detail": str(exc)}

            result = run_code_factory_task(
                project_dir=project_dir,
                project_name=project_name,
                prompt=prompt,
                delivered=delivered,
                next_evolution=next_evolution,
                use_ollama=use_ollama,
                ollama_url=resolved_ollama_url,
                should_abort=should_abort,
            )
            return "DONE", result

        if task_type == "RAG_INDEX":
            raw_target = payload.get("target_dir")
            mode = str(payload.get("mode") or "").strip().upper()
            chunk_size = int(payload.get("chunk_size", 800))
            overlap = int(payload.get("overlap", 120))
            if mode == "ALL_VAULTS" or not raw_target or str(raw_target).strip().upper() == "ALL_VAULTS":
                try:
                    result = index_all_obsidian_vaults(
                        allowed_roots=roots,
                        ollama_url=resolved_ollama_url,
                        core_url=resolved_core_url,
                        api_key=resolved_api_key,
                        chunk_size=chunk_size,
                        overlap=overlap,
                        should_abort=should_abort,
                    )
                    return "DONE", result
                except ValueError as exc:
                    return "FAILED", {"error": "NO_OBSIDIAN_VAULT_CONFIGURED", "detail": str(exc)}

            try:
                target_dir = validate_allowed_path(str(raw_target), roots, must_exist=True, expect_dir=True)
            except (PermissionError, FileNotFoundError, NotADirectoryError, ValueError) as exc:
                return "FAILED", {"error": "INVALID_OR_FORBIDDEN_TARGET_DIR", "detail": str(exc)}

            result = index_knowledge_directory(
                target_dir,
                allowed_roots=roots,
                ollama_url=resolved_ollama_url,
                core_url=resolved_core_url,
                api_key=resolved_api_key,
                chunk_size=chunk_size,
                overlap=overlap,
                sync_remote=bool(payload.get("sync", False)),
                should_abort=should_abort,
            )
            return "DONE", result

        return "FAILED", {"error": f"UNKNOWN_TASK_TYPE:{task_type}"}
    except RuntimeError as exc:
        if "ABORTED_BY_GOVERNOR" in str(exc):
            return "REQUEUE", {"aborted": True, "reason": "ABORTED_BY_GOVERNOR"}
        return "FAILED", {"error": str(exc)}
    except Exception as exc:  # noqa: BLE001 - reporta falha da tarefa sem derrubar o poller
        return "FAILED", {"error": str(exc)}


def poll_once(
    core_url: str,
    api_key: str,
    state_getter: Callable[[], str],
    *,
    allowed_roots: list[Path] | None = None,
    allow_heavy_task: Callable[[], bool] | None = None,
) -> bool:
    """Executa um ciclo de polling apenas quando o estado for IDLE (ADR-003)."""
    if state_getter() != "IDLE":
        return False
    if allow_heavy_task is not None and not allow_heavy_task():
        return False

    base = core_url.rstrip("/")
    headers = {"X-API-Key": api_key}
    resp = requests.get(f"{base}/api/internal/tasks/next", headers=headers, timeout=10)
    if resp.status_code != 200:
        return False

    task = resp.json()
    status, result = execute_task(
        task,
        state_getter,
        allowed_roots=allowed_roots,
        core_url=core_url,
        api_key=api_key,
    )
    if status == "REQUEUE":
        rq_resp = requests.post(
            f"{base}/api/internal/tasks/{task['id']}/requeue",
            json={"reason": result.get("reason", "GAMING_OR_ECO"), "result": result},
            headers=headers,
            timeout=10,
        )
        if rq_resp.status_code >= 400:
            requests.post(
                f"{base}/api/internal/tasks/{task['id']}/done",
                json={"status": "FAILED", "result": {**result, "requeue_http_status": rq_resp.status_code}},
                headers=headers,
                timeout=10,
            )
    else:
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
    """Busca tarefas pesadas apenas quando o PC esta ocioso (IDLE) e com RAM disponivel."""
    while not (stop_event and stop_event.is_set()):
        try:
            poll_once(
                core_url,
                api_key,
                state_getter,
                allow_heavy_task=lambda: not gov.is_low_ram(),
            )
            AUTO_SYNC_WATCHER.tick(
                core_url,
                api_key,
                state_getter,
                allow_heavy_task=lambda: not gov.is_low_ram(),
            )
        except requests.RequestException:
            pass
        if stop_event is not None:
            if stop_event.wait(interval_seconds):
                break
        else:
            time.sleep(interval_seconds)
