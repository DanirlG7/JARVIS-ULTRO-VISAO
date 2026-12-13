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


def test_poll_once_executes_janitor_code_factory_and_rag_index_within_allowed_roots(monkeypatch, tmp_path):
    monkeypatch.setenv("WORKER_ALLOWED_ROOTS", str(tmp_path))
    target = tmp_path / "scan"
    target.mkdir()
    (target / "a.txt").write_text("dup", encoding="utf-8")
    (target / "b.txt").write_text("dup", encoding="utf-8")
    quarantine = tmp_path / "quarantine"
    project_dir = tmp_path / "proj"

    kb_dir = tmp_path / "kb" / "01-arquitetura"
    kb_dir.mkdir(parents=True)
    (kb_dir / "arquitetura.md").write_text("Microsservicos J.A.R.V.I.S. e Postgres pgvector local.", encoding="utf-8")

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
            {
                "id": 12,
                "task_type": "RAG_INDEX",
                "payload": {
                    "target_dir": str(tmp_path / "kb"),
                },
            },
        ]
    )

    monkeypatch.setattr(
        poller.requests,
        "get",
        lambda *args, **kwargs: SimpleNamespace(status_code=200, json=lambda: next(tasks)),
    )

    def _fake_post(url, json=None, headers=None, timeout=None):
        if url.endswith("/api/embed"):
            return SimpleNamespace(status_code=200, json=lambda: {"embeddings": [[0.01] * 768]})
        posted.append((url, json))
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr("app.rag_indexer.requests.post", _fake_post)
    monkeypatch.setattr(poller.requests, "post", _fake_post)

    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: "IDLE") is True
    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: "IDLE") is True
    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: "IDLE") is True

    assert posted[0][0] == "http://127.0.0.1:8080/api/internal/tasks/10/done"
    assert posted[0][1]["status"] == "DONE"
    assert posted[0][1]["result"]["duplicates_count"] == 1
    assert (quarantine / "manifest.json").exists()

    assert posted[1][0] == "http://127.0.0.1:8080/api/internal/tasks/11/done"
    assert posted[1][1]["status"] == "DONE"
    assert posted[1][1]["result"]["project_name"] == "UltronTest"
    assert (project_dir / "ULTRON_REPORT.md").exists()

    assert posted[2][0] == "http://127.0.0.1:8080/api/internal/rag/upsert"
    assert len(posted[2][1]["chunks"]) == 1
    assert posted[2][1]["chunks"][0]["pillar"] == "01-arquitetura"
    assert posted[3][0] == "http://127.0.0.1:8080/api/internal/tasks/12/done"
    assert posted[3][1]["status"] == "DONE"
    assert posted[3][1]["result"]["chunks_indexed"] == 1


def test_execute_task_requeues_when_state_becomes_gaming_or_eco(monkeypatch, tmp_path):
    monkeypatch.setenv("WORKER_ALLOWED_ROOTS", str(tmp_path))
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
    assert status == "REQUEUE"
    assert result["aborted"] is True

    posted: list[tuple[str, dict]] = []
    monkeypatch.setattr(
        poller.requests,
        "get",
        lambda *args, **kwargs: SimpleNamespace(
            status_code=200,
            json=lambda: {
                "id": 99,
                "task_type": "FILE_JANITOR",
                "payload": {"target_dir": str(target), "quarantine_dir": str(tmp_path / "q")},
            },
        ),
    )
    monkeypatch.setattr(
        poller.requests,
        "post",
        lambda url, json=None, headers=None, timeout=None: posted.append((url, json))
        or SimpleNamespace(status_code=200),
    )
    states2 = iter(["IDLE", "IDLE", "ECO"])
    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: next(states2, "ECO")) is True
    assert posted[0][0] == "http://127.0.0.1:8080/api/internal/tasks/99/requeue"


def test_execute_task_blocks_unset_or_outside_allowed_roots_and_system_paths(monkeypatch, tmp_path):
    authorized = tmp_path / "authorized"
    authorized.mkdir()
    outside = tmp_path / "outside"
    outside.mkdir()

    # Sem WORKER_ALLOWED_ROOTS configurada -> fail-closed
    monkeypatch.delenv("WORKER_ALLOWED_ROOTS", raising=False)
    status_unset, res_unset = poller.execute_task(
        {
            "id": 98,
            "task_type": "FILE_JANITOR",
            "payload": {"target_dir": str(authorized), "quarantine_dir": str(authorized / "q")},
        },
        lambda: "IDLE",
    )
    assert status_unset == "FAILED"
    assert res_unset["error"] == "INVALID_OR_FORBIDDEN_TARGET_DIR"

    # Com WORKER_ALLOWED_ROOTS apenas em authorized -> bloqueia outside, Windows, Program Files e raiz
    monkeypatch.setenv("WORKER_ALLOWED_ROOTS", str(authorized))

    status_out, res_out = poller.execute_task(
        {
            "id": 99,
            "task_type": "FILE_JANITOR",
            "payload": {"target_dir": str(outside), "quarantine_dir": str(authorized / "q")},
        },
        lambda: "IDLE",
    )
    assert status_out == "FAILED"
    assert res_out["error"] == "INVALID_OR_FORBIDDEN_TARGET_DIR"

    status_q, res_q = poller.execute_task(
        {
            "id": 100,
            "task_type": "FILE_JANITOR",
            "payload": {"target_dir": str(authorized), "quarantine_dir": "C:/Windows/Temp"},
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

    # CODE_FACTORY aceita target_dir vindo do HUD e gera prompt fallback seguro
    hud_proj = authorized / "meu_app"
    status_cf, res_cf = poller.execute_task(
        {
            "id": 103,
            "task_type": "CODE_FACTORY",
            "payload": {
                "target_dir": str(hud_proj),
                "project_name": "HudApp",
            },
        },
        lambda: "IDLE",
    )
    assert status_cf == "DONE"
    assert res_cf["project_name"] == "HudApp"
    assert (hud_proj / "ULTRON_REPORT.md").exists()

    # RAG_INDEX em subpasta de 04-knowledge-base preserva caminho relativo a 04-knowledge-base
    kb_root = tmp_path / "04-knowledge-base"
    sub = kb_root / "01-arquitetura"
    sub.mkdir(parents=True)
    (sub / "doc.md").write_text("Documento de arquitetura para validar caminho relativo.", encoding="utf-8")
    monkeypatch.setenv("WORKER_ALLOWED_ROOTS", str(kb_root))
    captured_chunks: list[dict] = []

    def _fake_post_rag(url, json=None, headers=None, timeout=None):
        if url.endswith("/api/embed"):
            return SimpleNamespace(status_code=200, json=lambda: {"embeddings": [[0.02] * 768]})
        captured_chunks.extend(json["chunks"])
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr("app.rag_indexer.requests.post", _fake_post_rag)
    status_rag, _ = poller.execute_task(
        {
            "id": 104,
            "task_type": "RAG_INDEX",
            "payload": {"target_dir": str(sub)},
        },
        lambda: "IDLE",
    )
    assert status_rag == "DONE"
    assert captured_chunks[0]["pillar"] == "01-arquitetura"
    assert captured_chunks[0]["filePath"] == "01-arquitetura/doc.md"

    # Se /requeue retornar 500, poll_once finaliza como FAILED para nao prender tarefa em RUNNING
    fallback_posts: list[tuple[str, dict]] = []
    monkeypatch.setattr(
        poller.requests,
        "get",
        lambda *args, **kwargs: SimpleNamespace(
            status_code=200,
            json=lambda: {
                "id": 105,
                "task_type": "FILE_JANITOR",
                "payload": {"target_dir": str(authorized)},
            },
        ),
    )

    def _fake_requeue_500(url, json=None, headers=None, timeout=None):
        fallback_posts.append((url, json))
        if url.endswith("/requeue"):
            return SimpleNamespace(status_code=500)
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr(poller.requests, "post", _fake_requeue_500)
    states3 = iter(["IDLE", "GAMING"])
    assert poller.poll_once("http://127.0.0.1:8080", "secret-key", lambda: next(states3, "GAMING")) is True
    assert fallback_posts[0][0].endswith("/105/requeue")
    assert fallback_posts[1][0].endswith("/105/done")
    assert fallback_posts[1][1]["status"] == "FAILED"

    # Guarda de baixa RAM pausa poller pesado em IDLE e RAG_INDEX descarrega embedding ao concluir
    def _must_not_poll(*args, **kwargs):
        raise AssertionError("Nao deve puxar tarefa da fila quando low_ram_guard bloquear")

    monkeypatch.setattr(poller.requests, "get", _must_not_poll)
    assert (
        poller.poll_once(
            "http://127.0.0.1:8080",
            "secret-key",
            lambda: "IDLE",
            allow_heavy_task=lambda: False,
        )
        is False
    )

    embed_payloads: list[dict] = []

    def _fake_embed_and_unload(url, json=None, headers=None, timeout=None):
        if url.endswith("/api/embed"):
            embed_payloads.append(json)
            return SimpleNamespace(status_code=200, json=lambda: {"embeddings": [[0.03] * 768]})
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr("app.rag_indexer.requests.post", _fake_embed_and_unload)
    poller.execute_task(
        {"id": 106, "task_type": "RAG_INDEX", "payload": {"target_dir": str(sub)}},
        lambda: "IDLE",
    )
    assert embed_payloads[-1] == {"model": "nomic-embed-text:latest", "input": "unload", "keep_alive": 0}
