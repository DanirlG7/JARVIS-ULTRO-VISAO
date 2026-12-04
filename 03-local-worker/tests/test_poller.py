# 03-local-worker/tests/test_poller.py
from types import SimpleNamespace

from app.queue import poller


def test_send_heartbeat_uses_internal_endpoint_and_api_key(monkeypatch):
    captured: dict = {}

    def _fake_post(url, json=None, headers=None, timeout=None):
        captured["url"] = url
        captured["json"] = json
        captured["headers"] = headers
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr(poller.requests, "post", _fake_post)
    ok = poller.send_heartbeat("http://127.0.0.1:8080", "secret-key", "pc-cuiaba", "IDLE")
    assert ok is True
    assert captured["url"] == "http://127.0.0.1:8080/api/internal/heartbeat"
    assert captured["json"] == {"node": "pc-cuiaba", "state": "IDLE"}
    assert captured["headers"] == {"X-API-Key": "secret-key"}


def test_poll_once_skips_when_not_idle(monkeypatch):
    def _must_not_call(*args, **kwargs):
        raise AssertionError("Nao deve consultar tasks/next fora do estado IDLE")

    monkeypatch.setattr(poller.requests, "get", _must_not_call)
    for st in ("ACTIVE", "WORK", "GAMING", "ECO"):
        assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda s=st: s) is False


def test_poll_once_handles_204_no_content(monkeypatch):
    monkeypatch.setattr(
        poller.requests,
        "get",
        lambda *args, **kwargs: SimpleNamespace(status_code=204),
    )
    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: "IDLE") is False


def test_poll_once_executes_janitor_and_code_factory_tasks(monkeypatch, tmp_path):
    target = tmp_path / "scan"
    target.mkdir()
    (target / "a.txt").write_text("dup", encoding="utf-8")
    (target / "b.txt").write_text("dup", encoding="utf-8")
    quarantine = tmp_path / "quarantine"
    project_dir = tmp_path / "proj"

    posted: list[tuple[str, dict]] = []
    tasks = iter(
        [
            {
                "id": 10,
                "task_type": "FILE_JANITOR",
                "payload": {
                    "target_dir": str(target),
                    "quarantine_dir": str(quarantine),
                    "dry_run": True,
                },
            },
            {
                "id": 11,
                "task_type": "CODE_FACTORY",
                "payload": {
                    "project_dir": str(project_dir),
                    "project_name": "UltronTest",
                    "prompt": "Gerar relatorio",
                    "delivered": "Modulo X",
                    "next_evolution": "Adicionar cache",
                },
            },
        ]
    )

    monkeypatch.setattr(
        poller.requests,
        "get",
        lambda *args, **kwargs: SimpleNamespace(status_code=200, json=lambda: next(tasks)),
    )
    monkeypatch.setattr(
        poller.requests,
        "post",
        lambda url, json=None, headers=None, timeout=None: posted.append((url, json))
        or SimpleNamespace(status_code=200),
    )

    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: "IDLE") is True
    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: "IDLE") is True

    assert posted[0][0] == "http://127.0.0.1:8080/api/internal/tasks/10/done"
    assert posted[0][1]["status"] == "DONE"
    assert posted[0][1]["result"]["duplicates_count"] == 1
    assert (quarantine / "manifest.json").exists()

    assert posted[1][0] == "http://127.0.0.1:8080/api/internal/tasks/11/done"
    assert posted[1][1]["status"] == "DONE"
    assert (project_dir / "ULTRON_REPORT.md").exists()


def test_execute_task_aborts_if_state_becomes_gaming(tmp_path):
    target = tmp_path / "scan"
    target.mkdir()
    (target / "a.txt").write_text("abc", encoding="utf-8")
    (target / "b.txt").write_text("abc", encoding="utf-8")

    states = iter(["IDLE", "GAMING"])
    status, result = poller.execute_task(
        {
            "id": 99,
            "task_type": "FILE_JANITOR",
            "payload": {"target_dir": str(target), "quarantine_dir": str(tmp_path / "q")},
        },
        lambda: next(states, "GAMING"),
    )
    assert status == "FAILED"
    assert result["aborted"] is True


def test_execute_task_blocks_forbidden_system_paths_in_quarantine_and_project_dir(tmp_path):
    target = tmp_path / "scan"
    target.mkdir()

    status_q, res_q = poller.execute_task(
        {
            "id": 100,
            "task_type": "FILE_JANITOR",
            "payload": {"target_dir": str(target), "quarantine_dir": "C:/Windows/Temp"},
        },
        lambda: "IDLE",
    )
    assert status_q == "FAILED"
    assert res_q["error"] == "INVALID_OR_FORBIDDEN_QUARANTINE_DIR"

    status_p, res_p = poller.execute_task(
        {
            "id": 101,
            "task_type": "CODE_FACTORY",
            "payload": {
                "project_dir": "C:/Program Files/UltronTest",
                "project_name": "Evil",
            },
        },
        lambda: "IDLE",
    )
    assert status_p == "FAILED"
    assert res_p["error"] == "INVALID_OR_FORBIDDEN_PROJECT_DIR"

    status_root, res_root = poller.execute_task(
        {
            "id": 102,
            "task_type": "CODE_FACTORY",
            "payload": {
                "project_dir": "C:/",
                "project_name": "RootTest",
            },
        },
        lambda: "IDLE",
    )
    assert status_root == "FAILED"
    assert res_root["error"] == "INVALID_OR_FORBIDDEN_PROJECT_DIR"
