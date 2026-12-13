# 03-local-worker/tests/test_governor.py
from types import SimpleNamespace

import requests

from app.governor import resource_governor as gov


def _fake_procs(names: list[str]):
    return [SimpleNamespace(info={"name": n}) for n in names]


def test_detect_state_gaming_takes_precedence(monkeypatch):
    monkeypatch.setattr(gov.psutil, "process_iter", lambda attrs: _fake_procs(["code.exe", "cs2.exe"]))
    monkeypatch.setattr(gov, "idle_seconds", lambda: 2000.0)
    assert gov.detect_state() == "GAMING"


def test_detect_state_idle_and_eco(monkeypatch):
    monkeypatch.setattr(gov, "is_fullscreen_game_active", lambda: False)
    monkeypatch.setattr(gov.psutil, "process_iter", lambda attrs: _fake_procs(["explorer.exe"]))
    monkeypatch.setattr(gov, "idle_seconds", lambda: 901.0)

    monkeypatch.setattr(gov.time, "localtime", lambda: SimpleNamespace(tm_hour=14))
    assert gov.detect_state() == "IDLE"

    monkeypatch.setattr(gov.time, "localtime", lambda: SimpleNamespace(tm_hour=3))
    assert gov.detect_state() == "ECO"


def test_detect_state_work_and_active(monkeypatch):
    monkeypatch.setattr(gov, "is_fullscreen_game_active", lambda: False)
    monkeypatch.setattr(gov, "idle_seconds", lambda: 5.0)
    monkeypatch.setattr(gov.psutil, "process_iter", lambda attrs: _fake_procs(["Code.exe"]))
    assert gov.detect_state() == "WORK"

    monkeypatch.setattr(gov.psutil, "process_iter", lambda attrs: _fake_procs(["antigravity.exe"]))
    assert gov.detect_state() == "WORK"

    monkeypatch.setattr(gov.psutil, "process_iter", lambda attrs: _fake_procs(["explorer.exe", "upc.exe"]))
    assert gov.detect_state() == "ACTIVE"

    monkeypatch.setattr(gov.psutil, "process_iter", lambda attrs: _fake_procs(["explorer.exe", "grb_vulkan.exe"]))
    assert gov.detect_state() == "GAMING"


def test_unload_all_models_handles_generative_and_embedding(monkeypatch):
    posts: list[tuple[str, dict]] = []

    def _fake_get(url, timeout=None):
        assert url.endswith("/api/ps")
        return SimpleNamespace(
            status_code=200,
            json=lambda: {
                "models": [
                    {"name": "qwen2.5-coder:7b"},
                    {"name": "nomic-embed-text:latest"},
                ]
            },
        )

    def _fake_post(url, json=None, timeout=None):
        posts.append((url, json))
        return SimpleNamespace(status_code=200)

    monkeypatch.setattr(gov.requests, "get", _fake_get)
    monkeypatch.setattr(gov.requests, "post", _fake_post)

    gov.unload_all_models()

    assert len(posts) == 2
    assert posts[0][0].endswith("/api/generate")
    assert posts[0][1] == {"model": "qwen2.5-coder:7b", "keep_alive": 0}
    assert posts[1][0].endswith("/api/embed")
    assert posts[1][1] == {"model": "nomic-embed-text:latest", "input": "unload", "keep_alive": 0}


def test_unload_all_models_falls_back_to_ollama_stop_on_failure(monkeypatch):
    stopped: list[str] = []

    monkeypatch.setattr(
        gov.requests,
        "get",
        lambda url, timeout=None: SimpleNamespace(
            status_code=200,
            json=lambda: {"models": [{"name": "nomic-embed-text:latest"}]},
        ),
    )
    monkeypatch.setattr(
        gov.requests,
        "post",
        lambda url, json=None, timeout=None: SimpleNamespace(status_code=500),
    )
    monkeypatch.setattr(gov, "_stop_model_cli", lambda name: stopped.append(name))

    gov.unload_all_models()
    assert stopped == ["nomic-embed-text:latest"]


def test_unload_all_models_ignores_ps_connection_error(monkeypatch):
    def _raise(*args, **kwargs):
        raise requests.ConnectionError("ollama offline")

    monkeypatch.setattr(gov.requests, "get", _raise)
    gov.unload_all_models()


def test_detect_state_fullscreen_and_post_game_cooldown_and_low_ram(monkeypatch):
    monkeypatch.setenv("GAME_COOLDOWN_SECONDS", "45")
    monkeypatch.setenv("WORKER_LOW_RAM_MB", "1800")
    gov._GAME_LAST_SEEN_MONOTONIC = None

    monkeypatch.setattr(gov, "idle_seconds", lambda: 2.0)
    monkeypatch.setattr(gov.psutil, "process_iter", lambda attrs: _fake_procs(["explorer.exe"]))
    monkeypatch.setattr(gov.psutil, "virtual_memory", lambda: SimpleNamespace(available=3200 * 1024 * 1024))

    monkeypatch.setattr(gov, "is_fullscreen_game_active", lambda: True)
    assert gov.evaluate_state_with_cooldown(100.0) == "GAMING"
    assert gov.RUNTIME_METRICS["low_ram_guard"] is False

    # Mesmo apos fechar jogo/fullscreen, mantem GAMING durante os 45s de cooldown
    monkeypatch.setattr(gov, "is_fullscreen_game_active", lambda: False)
    assert gov.evaluate_state_with_cooldown(130.0) == "GAMING"
    assert gov.RUNTIME_METRICS["cooldown_remaining_s"] == 15.0

    # Apos expirar cooldown, alterna para ACTIVE normal
    assert gov.evaluate_state_with_cooldown(146.0) == "ACTIVE"
    assert gov.RUNTIME_METRICS["cooldown_remaining_s"] == 0.0

    # Baixa RAM ativa protecao low_ram_guard
    monkeypatch.setattr(gov.psutil, "virtual_memory", lambda: SimpleNamespace(available=1200 * 1024 * 1024))
    assert gov.is_low_ram() is True
