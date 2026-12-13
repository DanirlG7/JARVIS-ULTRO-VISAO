# 03-local-worker/tests/test_worker_api.py
from types import SimpleNamespace

import pytest
import requests
from fastapi.testclient import TestClient

from app.governor import resource_governor as gov
from app.main import app


@pytest.fixture(autouse=True)
def _worker_test_env(monkeypatch):
    monkeypatch.setenv("WORKER_API_KEY", "test-worker-key-32-characters-long")
    monkeypatch.setenv("OLLAMA_URL", "http://127.0.0.1:11434")
    monkeypatch.setenv("OLLAMA_MAX_INPUT_CHARS", "16000")
    monkeypatch.setenv("OLLAMA_MAX_SYSTEM_CHARS", "8000")
    monkeypatch.setenv("OLLAMA_GENERATE_TIMEOUT_SECONDS", "60")
    monkeypatch.setenv("OLLAMA_EMBED_TIMEOUT_SECONDS", "15")
    monkeypatch.setenv("WORKER_DISABLE_BACKGROUND_LOOPS", "1")
    gov.STATE["current"] = "ACTIVE"
    yield
    gov.STATE["current"] = "ACTIVE"


def _headers(key: str = "test-worker-key-32-characters-long") -> dict[str, str]:
    return {"X-API-Key": key}


def test_health_is_public():
    with TestClient(app) as client:
        resp = client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"ok": True, "state": "ACTIVE"}


def test_protected_routes_return_401_without_or_with_wrong_key():
    gov.STATE["current"] = "GAMING"
    with TestClient(app) as client:
        assert client.get("/state").status_code == 401
        assert client.get("/state", headers=_headers("wrong-key")).status_code == 401

        gen_payload = {"model": "qwen2.5-coder:7b", "prompt": "oi"}
        assert client.post("/ollama/generate", json=gen_payload).status_code == 401
        assert (
            client.post("/ollama/generate", json=gen_payload, headers=_headers("wrong-key")).status_code
            == 401
        )

        embed_payload = {"model": "nomic-embed-text:latest", "input": "oi"}
        assert client.post("/ollama/embed", json=embed_payload).status_code == 401
        assert (
            client.post("/ollama/embed", json=embed_payload, headers=_headers("wrong-key")).status_code
            == 401
        )


@pytest.mark.parametrize("blocked_state", ["GAMING", "ECO", "UNKNOWN"])
def test_ollama_endpoints_return_503_when_blocked_state(monkeypatch, blocked_state):
    gov.STATE["current"] = blocked_state

    def _must_not_call(*args, **kwargs):
        raise AssertionError("Ollama nao deve ser chamado quando estado bloqueia inferencia")

    monkeypatch.setattr("app.ollama_proxy.requests.post", _must_not_call)

    with TestClient(app) as client:
        gen_resp = client.post(
            "/ollama/generate",
            json={"model": "qwen2.5-coder:7b", "prompt": "hello"},
            headers=_headers(),
        )
        embed_resp = client.post(
            "/ollama/embed",
            json={"model": "nomic-embed-text:latest", "input": "hello"},
            headers=_headers(),
        )

    assert gen_resp.status_code == 503
    assert gen_resp.headers.get("retry-after") == "60"
    assert blocked_state in gen_resp.json()["detail"]

    assert embed_resp.status_code == 503
    assert embed_resp.headers.get("retry-after") == "60"
    assert blocked_state in embed_resp.json()["detail"]


@pytest.mark.parametrize("allowed_state", ["IDLE", "WORK", "ACTIVE"])
def test_ollama_generate_returns_200_in_allowed_states(monkeypatch, allowed_state):
    gov.STATE["current"] = allowed_state
    captured: dict = {}

    def _fake_post(url, json=None, timeout=None):
        captured["url"] = url
        captured["json"] = json
        captured["timeout"] = timeout
        return SimpleNamespace(
            status_code=200,
            json=lambda: {
                "response": "Resposta local OK",
                "prompt_eval_count": 12,
                "eval_count": 34,
            },
        )

    monkeypatch.setattr("app.ollama_proxy.requests.post", _fake_post)

    with TestClient(app) as client:
        resp = client.post(
            "/ollama/generate",
            json={
                "model": "qwen2.5-coder:7b",
                "prompt": "Explique o estado",
                "system": "Seja conciso.",
                "options": {"temperature": 0.2, "num_predict": 128},
            },
            headers=_headers(),
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["model"] == "qwen2.5-coder:7b"
    assert body["response"] == "Resposta local OK"
    assert body["tokens_in"] == 12
    assert body["tokens_out"] == 34
    assert body["state"] == allowed_state
    assert isinstance(body["latency_ms"], int)
    assert captured["url"] == "http://127.0.0.1:11434/api/generate"
    assert captured["json"]["stream"] is False
    assert captured["json"]["keep_alive"] in ("60s", "20s")
    assert captured["json"]["system"] == "Seja conciso."
    assert captured["json"]["options"] == {"temperature": 0.2, "num_predict": 128}
    assert captured["timeout"] == 60.0


@pytest.mark.parametrize("allowed_state", ["IDLE", "WORK", "ACTIVE"])
def test_ollama_embed_returns_200_in_allowed_states(monkeypatch, allowed_state):
    gov.STATE["current"] = allowed_state
    fake_vector = [0.01] * 768

    def _fake_post(url, json=None, timeout=None):
        assert url == "http://127.0.0.1:11434/api/embed"
        assert json == {"model": "nomic-embed-text:latest", "input": "vetor teste"}
        assert timeout == 15.0
        return SimpleNamespace(status_code=200, json=lambda: {"embeddings": [fake_vector]})

    monkeypatch.setattr("app.ollama_proxy.requests.post", _fake_post)

    with TestClient(app) as client:
        resp = client.post(
            "/ollama/embed",
            json={"model": "nomic-embed-text:latest", "input": "vetor teste"},
            headers=_headers(),
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["model"] == "nomic-embed-text:latest"
    assert body["dimensions"] == 768
    assert len(body["embedding"]) == 768
    assert body["state"] == allowed_state


def test_allowlist_and_options_validation():
    gov.STATE["current"] = "IDLE"
    with TestClient(app) as client:
        r1 = client.post(
            "/ollama/generate",
            json={"model": "qwen3:8b", "prompt": "oi"},
            headers=_headers(),
        )
        r2 = client.post(
            "/ollama/generate",
            json={"model": "nomic-embed-text:latest", "prompt": "oi"},
            headers=_headers(),
        )
        r3 = client.post(
            "/ollama/embed",
            json={"model": "qwen2.5-coder:7b", "input": "oi"},
            headers=_headers(),
        )
        r4 = client.post(
            "/ollama/generate",
            json={"model": "qwen2.5-coder:7b", "prompt": "oi", "options": {"seed": 42}},
            headers=_headers(),
        )
        r5 = client.post(
            "/ollama/generate",
            json={"model": "qwen2.5-coder:7b", "prompt": "oi", "options": {"temperature": True}},
            headers=_headers(),
        )

    for r in (r1, r2, r3, r4, r5):
        assert r.status_code == 400


def test_input_limits_return_413(monkeypatch):
    monkeypatch.setenv("OLLAMA_MAX_INPUT_CHARS", "20")
    monkeypatch.setenv("OLLAMA_MAX_SYSTEM_CHARS", "10")
    gov.STATE["current"] = "IDLE"

    with TestClient(app) as client:
        r_prompt = client.post(
            "/ollama/generate",
            json={"model": "qwen2.5-coder:7b", "prompt": "x" * 21},
            headers=_headers(),
        )
        r_sys = client.post(
            "/ollama/generate",
            json={"model": "qwen2.5-coder:7b", "prompt": "ok", "system": "s" * 11},
            headers=_headers(),
        )
        r_embed = client.post(
            "/ollama/embed",
            json={"model": "nomic-embed-text:latest", "input": "y" * 21},
            headers=_headers(),
        )

    assert r_prompt.status_code == 413
    assert r_sys.status_code == 413
    assert r_embed.status_code == 413


def test_upstream_timeout_and_error_mapping(monkeypatch):
    gov.STATE["current"] = "IDLE"

    def _timeout(*args, **kwargs):
        raise requests.Timeout("timed out")

    monkeypatch.setattr("app.ollama_proxy.requests.post", _timeout)
    with TestClient(app) as client:
        r_timeout = client.post(
            "/ollama/generate",
            json={"model": "qwen2.5-coder:7b", "prompt": "oi"},
            headers=_headers(),
        )
    assert r_timeout.status_code == 504

    def _conn_err(*args, **kwargs):
        raise requests.ConnectionError("refused")

    monkeypatch.setattr("app.ollama_proxy.requests.post", _conn_err)
    with TestClient(app) as client:
        r_err = client.post(
            "/ollama/embed",
            json={"model": "nomic-embed-text:latest", "input": "oi"},
            headers=_headers(),
        )
    assert r_err.status_code == 502


def test_lifespan_fails_fast_on_placeholder_or_missing_api_key(monkeypatch):
    monkeypatch.setenv("WORKER_API_KEY", "mesma-chave-do-nucleo")
    with pytest.raises(RuntimeError, match="WORKER_API_KEY"):
        with TestClient(app):
            pass


def test_state_telemetry_and_dynamic_keep_alive_under_low_ram(monkeypatch):
    monkeypatch.setenv("OLLAMA_KEEP_ALIVE", "60s")
    monkeypatch.setenv("OLLAMA_LOW_RAM_KEEP_ALIVE", "20s")
    monkeypatch.setenv("WORKER_LOW_RAM_MB", "1800")
    gov.STATE["current"] = "ACTIVE"

    monkeypatch.setattr(gov.psutil, "virtual_memory", lambda: SimpleNamespace(available=1000 * 1024 * 1024))
    captured: dict = {}

    def _fake_post(url, json=None, timeout=None):
        captured["json"] = json
        return SimpleNamespace(
            status_code=200,
            json=lambda: {"response": "ok", "prompt_eval_count": 3, "eval_count": 2},
        )

    monkeypatch.setattr("app.ollama_proxy.requests.post", _fake_post)

    with TestClient(app) as client:
        st = client.get("/state", headers=_headers())
        assert st.status_code == 200
        body = st.json()
        assert body["state"] == "ACTIVE"
        assert body["low_ram_guard"] is True
        assert body["ollama_keep_alive"] == "20s"

        gen = client.post(
            "/ollama/generate",
            json={"model": "qwen2.5-coder:7b", "prompt": "oi"},
            headers=_headers(),
        )
        assert gen.status_code == 200
        assert captured["json"]["keep_alive"] == "20s"
