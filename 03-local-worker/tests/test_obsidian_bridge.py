# 03-local-worker/tests/test_obsidian_bridge.py
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app import files_and_shortcuts, obsidian_bridge, rag_indexer
from app.governor import resource_governor as gov
from app.main import app
from app.queue import poller


@pytest.fixture(autouse=True)
def _obsidian_env(monkeypatch, tmp_path):
    monkeypatch.setenv("WORKER_API_KEY", "test-worker-key-32-characters-long")
    monkeypatch.setenv("WORKER_DISABLE_BACKGROUND_LOOPS", "1")

    kb_vault = tmp_path / "04-knowledge-base"
    (kb_vault / "00-Entrada-e-Diario").mkdir(parents=True)
    (kb_vault / "06-Projetos").mkdir(parents=True)
    (kb_vault / ".obsidian").mkdir()
    (kb_vault / ".obsidian" / "workspace.json").write_text('{"secret":"ignore"}', encoding="utf-8")
    (kb_vault / ".trash").mkdir()
    (kb_vault / ".trash" / "apagada.md").write_text("# Apagada\nNao deve aparecer", encoding="utf-8")

    ext_vault = tmp_path / "Obsidian-Estudos"
    (ext_vault / ".obsidian").mkdir(parents=True)
    (ext_vault / "3 JAVA").mkdir()
    (ext_vault / "3 JAVA" / "Spring-Security.md").write_text(
        """---
title: Spring Security JWT
tags: [java, seguranca]
---

# Autenticacao Stateless

Usar filtro `OncePerRequestFilter` e assinatura [[JJWT-HS256]].
#backend
""",
        encoding="utf-8",
    )

    monkeypatch.setenv("WORKER_ALLOWED_ROOTS", f"{kb_vault};{ext_vault}")
    monkeypatch.setenv("OBSIDIAN_VAULT_PATHS", f"{kb_vault};{ext_vault}")
    monkeypatch.setenv("OBSIDIAN_WRITE_ROOT", str(kb_vault))
    gov.STATE["current"] = "ACTIVE"
    yield
    gov.STATE["current"] = "ACTIVE"


def _headers() -> dict[str, str]:
    return {"X-API-Key": "test-worker-key-32-characters-long"}


def test_obsidian_endpoints_enforce_auth_and_gaming_503(tmp_path):
    gov.STATE["current"] = "GAMING"
    with TestClient(app) as client:
        assert client.get("/obsidian/status").status_code == 401
        assert client.post("/obsidian/search", json={"query": "Spring"}).status_code == 401
        assert client.get("/obsidian/status", headers=_headers()).status_code == 503
        assert client.post("/obsidian/search", json={"query": "Spring"}, headers=_headers()).status_code == 503
        assert (
            client.post(
                "/obsidian/daily/append",
                json={"heading": "Teste", "content": "Bloqueado em jogo"},
                headers=_headers(),
            ).status_code
            == 503
        )


def test_obsidian_status_search_write_daily_and_shortcut(tmp_path):
    kb_vault = tmp_path / "04-knowledge-base"
    with TestClient(app) as client:
        status_resp = client.get("/obsidian/status", headers=_headers())
        assert status_resp.status_code == 200
        status_data = status_resp.json()
        assert status_data["write_root"] == str(kb_vault.resolve())
        assert len(status_data["vaults"]) == 2

        write_resp = client.post(
            "/obsidian/note",
            json={
                "folder": "06-Projetos",
                "filename": "Mark-II",
                "title": "Plano Mark II",
                "content": "Consolidar integracao com Obsidian e pgvector.",
                "tags": ["projeto", "jarvis"],
                "wikilinks": ["00-Painel-Cerebro"],
                "mode": "create_or_replace",
            },
            headers=_headers(),
        )
        assert write_resp.status_code == 200
        written = kb_vault / "06-Projetos" / "Mark-II.md"
        assert written.exists()
        written_text = written.read_text(encoding="utf-8")
        assert "title: \"Plano Mark II\"" in written_text
        assert "[[00-Painel-Cerebro]]" in written_text

        # Bloqueia tentativa de gravar em .obsidian ou traversal
        assert (
            client.post(
                "/obsidian/note",
                json={
                    "folder": ".obsidian",
                    "filename": "hack",
                    "content": "nope",
                },
                headers=_headers(),
            ).status_code
            == 400
        )

        daily_resp = client.post(
            "/obsidian/daily/append",
            json={
                "heading": "Briefing Matinal (06:30)",
                "content": "Tudo operando dentro do limite.",
                "date": "2026-12-21",
                "tags": ["briefing"],
            },
            headers=_headers(),
        )
        assert daily_resp.status_code == 200
        daily_file = kb_vault / "00-Entrada-e-Diario" / "2026-12-21.md"
        assert daily_file.exists()
        assert "Briefing Matinal (06:30)" in daily_file.read_text(encoding="utf-8")

        # Busca encontra notas nos dois vaults e ignora .trash / .obsidian
        search_resp = client.post(
            "/obsidian/search",
            json={"query": "Spring Security", "max_results": 5},
            headers=_headers(),
        )
        assert search_resp.status_code == 200
        matches = search_resp.json()["matches"]
        assert len(matches) >= 1
        assert matches[0]["vault"] == "Obsidian-Estudos"
        assert "java" in matches[0]["tags"]

        trash_search = client.post(
            "/obsidian/search",
            json={"query": "Apagada", "max_results": 5},
            headers=_headers(),
        )
        assert trash_search.status_code == 200
        assert trash_search.json()["matches"] == []

    # Atalho OPEN_OBSIDIAN_NOTE gera URI obsidian://open?path=...
    launched: list[tuple[str, str]] = []
    shortcut_res = files_and_shortcuts.run_safe_shortcut(
        files_and_shortcuts.ShortcutRunRequest(action="OPEN_OBSIDIAN_NOTE", target=str(written)),
        "ACTIVE",
        allowed_roots=[kb_vault.resolve()],
        launcher=lambda kind, tgt: launched.append((kind, tgt)),
    )
    assert shortcut_res.ok is True
    assert launched[0][0] == "URL"
    assert launched[0][1].startswith("obsidian://open?vault=04-knowledge-base&file=06-Projetos/Mark-II.md")


def test_obsidian_chunking_and_all_vaults_sync_with_hash_cache_and_orphan_prune(monkeypatch, tmp_path):
    kb_vault = tmp_path / "04-knowledge-base"
    ext_vault = tmp_path / "Obsidian-Estudos"
    (kb_vault / "01-arquitetura").mkdir(parents=True)
    (kb_vault / "01-arquitetura" / "decisao.md").write_text(
        "# Decisao\n\nTexto arquitetural curto.", encoding="utf-8"
    )

    chunks = rag_indexer.chunk_markdown_obsidian(
        (ext_vault / "3 JAVA" / "Spring-Security.md").read_text(encoding="utf-8"),
        fallback_title="Spring-Security",
    )
    assert len(chunks) == 1
    assert "Nota: Spring Security JWT" in chunks[0]
    assert "Secao: Autenticacao Stateless" in chunks[0]
    assert "#java" in chunks[0]

    sync_calls: list[dict] = []
    upserted: list[dict] = []
    embed_calls = 0

    def _fake_get(url, params=None, headers=None, timeout=None):
        return SimpleNamespace(status_code=200, json=lambda: {"hashes": {}})

    def _fake_post(url, json=None, headers=None, timeout=None):
        nonlocal embed_calls
        if url.endswith("/api/embed"):
            if json.get("keep_alive") == 0:
                return SimpleNamespace(status_code=200, json=lambda: {})
            embed_calls += 1
            return SimpleNamespace(status_code=200, json=lambda: {"embeddings": [[0.03] * 768]})
        if url.endswith("/api/internal/rag/upsert"):
            upserted.extend(json["chunks"])
            return SimpleNamespace(status_code=200, json=lambda: {"upsertedCount": len(json["chunks"])})
        if url.endswith("/api/internal/rag/sync"):
            sync_calls.append(json)
            return SimpleNamespace(status_code=200, json=lambda: {"deletedCount": 1})
        return SimpleNamespace(status_code=200, json=lambda: {})

    monkeypatch.setattr("app.rag_indexer.requests.get", _fake_get)
    monkeypatch.setattr("app.rag_indexer.requests.post", _fake_post)

    status, result = poller.execute_task(
        {"id": 77, "task_type": "RAG_INDEX", "payload": {"mode": "ALL_VAULTS"}},
        lambda: "IDLE",
    )
    assert status == "DONE"
    assert result["mode"] == "ALL_VAULTS"
    assert result["vaults_count"] == 2
    assert result["deleted_orphans"] == 2
    assert embed_calls == 2
    assert any(c["filePath"] == "01-arquitetura/decisao.md" for c in upserted)
    assert any(c["filePath"] == "obsidian-estudos/3 JAVA/Spring-Security.md" for c in upserted)
    assert len(sync_calls) == 2

    # Segunda passagem com hashes iguais deve pular 100% dos embeddings sem chamar Ollama
    existing_map = {c["filePath"]: {str(c["chunkIndex"]): c["contentHash"]} for c in upserted}
    embed_calls_before = embed_calls
    monkeypatch.setattr(
        "app.rag_indexer.requests.get",
        lambda url, params=None, headers=None, timeout=None: SimpleNamespace(
            status_code=200,
            json=lambda: {"hashes": existing_map},
        ),
    )
    status2, result2 = poller.execute_task(
        {"id": 78, "task_type": "RAG_INDEX", "payload": {"mode": "ALL_VAULTS"}},
        lambda: "IDLE",
    )
    assert status2 == "DONE"
    assert result2["skipped_unchanged"] == 2
    assert result2["chunks_indexed"] == 0
    assert embed_calls == embed_calls_before


def test_auto_sync_watcher_debounces_edits_and_blocks_gaming_or_low_ram(monkeypatch, tmp_path):
    kb_vault = tmp_path / "04-knowledge-base"
    note = kb_vault / "06-Projetos" / "ideia.md"
    note.write_text("# Ideia\nConteudo inicial", encoding="utf-8")

    monkeypatch.setenv("OBSIDIAN_AUTO_SYNC_ENABLED", "1")
    monkeypatch.setenv("OBSIDIAN_AUTO_SYNC_DEBOUNCE_SECONDS", "30")
    monkeypatch.setenv("OBSIDIAN_AUTO_SYNC_MIN_INTERVAL_SECONDS", "60")

    clock_val = 100.0
    sync_runs: list[str] = []

    def _fake_index(**kwargs):
        sync_runs.append("synced")
        return {"files_indexed": 1, "chunks_indexed": 1}

    watcher = obsidian_bridge.ObsidianAutoSyncWatcher(
        time_fn=lambda: clock_val,
        now_iso_fn=lambda: "2026-12-21T05:35:00-04:00",
    )

    # Em WORK na partida, apenas fixa o baseline sem rodar sync
    assert watcher.tick("http://127.0.0.1:8080", "k", lambda: "WORK", index_fn=_fake_index) is False
    assert sync_runs == []

    # Sem mudancas -> no-op
    assert watcher.tick("http://127.0.0.1:8080", "k", lambda: "WORK", index_fn=_fake_index) is False
    assert sync_runs == []

    # Usuario edita uma nota -> inicia janela de debounce (nao dispara ainda)
    note.write_text("# Ideia\nConteudo atualizado agora!", encoding="utf-8")
    clock_val = 110.0
    assert watcher.tick("http://127.0.0.1:8080", "k", lambda: "WORK", index_fn=_fake_index) is False
    clock_val = 125.0
    assert watcher.tick("http://127.0.0.1:8080", "k", lambda: "WORK", index_fn=_fake_index) is False
    assert sync_runs == []

    # Em GAMING ou LOW_RAM, continua bloqueado mesmo apos debounce
    clock_val = 145.0
    assert watcher.tick("http://127.0.0.1:8080", "k", lambda: "GAMING", index_fn=_fake_index) is False
    assert (
        watcher.tick(
            "http://127.0.0.1:8080",
            "k",
            lambda: "WORK",
            allow_heavy_task=lambda: False,
            index_fn=_fake_index,
        )
        is False
    )
    assert sync_runs == []

    # Em WORK com RAM livre apos debounce -> sincroniza automaticamente
    assert (
        watcher.tick(
            "http://127.0.0.1:8080",
            "k",
            lambda: "WORK",
            allow_heavy_task=lambda: True,
            index_fn=_fake_index,
        )
        is True
    )
    assert sync_runs == ["synced"]
    assert watcher.last_sync_at == "2026-12-21T05:35:00-04:00"

    # Proximo tick sem edicao -> zero chamadas
    clock_val = 300.0
    assert watcher.tick("http://127.0.0.1:8080", "k", lambda: "IDLE", index_fn=_fake_index) is False
    assert sync_runs == ["synced"]
