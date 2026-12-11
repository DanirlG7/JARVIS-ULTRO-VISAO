# 03-local-worker/tests/test_files_and_shortcuts.py
import zlib
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app import files_and_shortcuts
from app.governor import resource_governor as gov
from app.main import app


@pytest.fixture(autouse=True)
def _worker_files_env(monkeypatch, tmp_path):
    monkeypatch.setenv("WORKER_API_KEY", "test-worker-key-32-characters-long")
    monkeypatch.setenv("WORKER_DISABLE_BACKGROUND_LOOPS", "1")
    allowed = tmp_path / "recibos"
    allowed.mkdir()
    monkeypatch.setenv("WORKER_ALLOWED_ROOTS", str(allowed))
    monkeypatch.setenv("WORKER_ALLOWED_APPS", "vscode=code.exe")
    monkeypatch.setenv("WORKER_ALLOWED_URLS", "https://github.com")
    gov.STATE["current"] = "ACTIVE"
    yield
    gov.STATE["current"] = "ACTIVE"


def _headers() -> dict[str, str]:
    return {"X-API-Key": "test-worker-key-32-characters-long"}


def test_files_and_shortcuts_require_api_key_and_block_gaming_eco(tmp_path):
    allowed = tmp_path / "recibos"
    gov.STATE["current"] = "GAMING"

    with TestClient(app) as client:
        assert client.post("/files/list", json={"path": str(allowed)}).status_code == 401
        assert client.post("/files/read", json={"path": str(allowed / "nota.txt")}).status_code == 401
        assert client.post("/shortcuts/run", json={"action": "OPEN_ALLOWED_DIR", "target": str(allowed)}).status_code == 401

        assert client.post("/files/list", json={"path": str(allowed)}, headers=_headers()).status_code == 503
        assert client.post("/files/read", json={"path": str(allowed / "nota.txt")}, headers=_headers()).status_code == 503
        assert (
            client.post(
                "/shortcuts/run",
                json={"action": "OPEN_ALLOWED_DIR", "target": str(allowed)},
                headers=_headers(),
            ).status_code
            == 503
        )

    gov.STATE["current"] = "ECO"
    with TestClient(app) as client:
        assert client.post("/files/list", json={"path": str(allowed)}, headers=_headers()).status_code == 503


def test_files_list_and_read_enforce_allowed_roots_secrets_and_parse_pdf(tmp_path):
    allowed = tmp_path / "recibos"
    outside = tmp_path / "segredo"
    outside.mkdir()
    (outside / "privado.txt").write_text("nao ler", encoding="utf-8")

    (allowed / "fatura_energia.txt").write_text("Energisa R$ 245,90 vence 15/12/2026", encoding="utf-8")
    (allowed / ".env").write_text("SECRET=123", encoding="utf-8")

    compressed_stream = zlib.compress(b"BT (Recibo Agua R$ 98,50) Tj ET")
    fake_pdf = b"%PDF-1.4\n1 0 obj\n<< /Length 30 >>\nstream\n" + compressed_stream + b"\nendstream\nendobj\n%%EOF"
    (allowed / "recibo.pdf").write_bytes(fake_pdf)

    with TestClient(app) as client:
        # Lista apenas arquivos seguros (oculta .env)
        list_resp = client.post("/files/list", json={"path": str(allowed)}, headers=_headers())
        assert list_resp.status_code == 200
        names = [entry["name"] for entry in list_resp.json()["entries"]]
        assert "fatura_energia.txt" in names
        assert "recibo.pdf" in names
        assert ".env" not in names

        # Leitura de texto e PDF autorizados
        read_txt = client.post("/files/read", json={"path": str(allowed / "fatura_energia.txt")}, headers=_headers())
        assert read_txt.status_code == 200
        assert "Energisa R$ 245,90" in read_txt.json()["content"]

        read_pdf = client.post("/files/read", json={"path": str(allowed / "recibo.pdf")}, headers=_headers())
        assert read_pdf.status_code == 200
        assert "Recibo Agua R$ 98,50" in read_pdf.json()["content"]

        # Bloqueia .env e caminho fora de WORKER_ALLOWED_ROOTS
        assert client.post("/files/read", json={"path": str(allowed / ".env")}, headers=_headers()).status_code == 403
        assert client.post("/files/list", json={"path": str(outside)}, headers=_headers()).status_code == 403
        assert client.post("/files/read", json={"path": str(outside / "privado.txt")}, headers=_headers()).status_code == 403
        assert client.post("/files/read", json={"path": "C:/Windows/System32/drivers/etc/hosts"}, headers=_headers()).status_code == 403


def test_shortcuts_enforce_strict_allowlists_without_shell(monkeypatch, tmp_path):
    allowed = tmp_path / "recibos"
    doc = allowed / "fatura.txt"
    doc.write_text("ok", encoding="utf-8")
    exe_file = allowed / "malware.exe"
    exe_file.write_text("mz", encoding="utf-8")

    launched: list[tuple[str, str]] = []
    resp_dir = files_and_shortcuts.run_safe_shortcut(
        files_and_shortcuts.ShortcutRunRequest(action="OPEN_ALLOWED_DIR", target=str(allowed)),
        "ACTIVE",
        allowed_roots=[allowed.resolve()],
        allowed_apps={"vscode": "code.exe"},
        allowed_urls=["https://github.com"],
        launcher=lambda kind, tgt: launched.append((kind, tgt)),
    )
    assert resp_dir.ok is True
    assert launched[-1] == ("DIR", str(allowed.resolve()))

    resp_url = files_and_shortcuts.run_safe_shortcut(
        files_and_shortcuts.ShortcutRunRequest(action="OPEN_ALLOWED_URL", target="https://github.com/danirlg7"),
        "WORK",
        allowed_roots=[allowed.resolve()],
        allowed_apps={"vscode": "code.exe"},
        allowed_urls=["https://github.com"],
        launcher=lambda kind, tgt: launched.append((kind, tgt)),
    )
    assert resp_url.ok is True

    resp_app = files_and_shortcuts.run_safe_shortcut(
        files_and_shortcuts.ShortcutRunRequest(action="LAUNCH_ALLOWED_APP", target="vscode"),
        "IDLE",
        allowed_roots=[allowed.resolve()],
        allowed_apps={"vscode": "code.exe"},
        allowed_urls=["https://github.com"],
        launcher=lambda kind, tgt: launched.append((kind, tgt)),
    )
    assert resp_app.ok is True
    assert launched[-1] == ("APP", "code.exe")

    with TestClient(app) as client:
        assert (
            client.post(
                "/shortcuts/run",
                json={"action": "OPEN_ALLOWED_FILE", "target": str(exe_file)},
                headers=_headers(),
            ).status_code
            == 400
        )
        assert (
            client.post(
                "/shortcuts/run",
                json={"action": "OPEN_ALLOWED_URL", "target": "https://evil.example"},
                headers=_headers(),
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/shortcuts/run",
                json={"action": "LAUNCH_ALLOWED_APP", "target": "powershell"},
                headers=_headers(),
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/shortcuts/run",
                json={"action": "ARBITRARY_SHELL", "target": "whoami"},
                headers=_headers(),
            ).status_code
            == 400
        )
        assert (
            client.post(
                "/shortcuts/run",
                json={"action": "OPEN_ALLOWED_DIR", "target": "   "},
                headers=_headers(),
            ).status_code
            == 400
        )
        assert (
            client.post(
                "/shortcuts/run",
                json={"action": "OPEN_ALLOWED_FILE", "target": str(allowed / "bad\x00.txt")},
                headers=_headers(),
            ).status_code
            == 400
        )

        # Leitura com max_bytes respeita limite de memoria e truncamento
        big_txt = allowed / "grande.log"
        big_txt.write_text("Linha repetida para testar limite\n" * 40, encoding="utf-8")
        trunc_resp = client.post(
            "/files/read",
            json={"path": str(big_txt), "max_bytes": 256},
            headers=_headers(),
        )
        assert trunc_resp.status_code == 200
        assert trunc_resp.json()["truncated"] is True
        assert len(trunc_resp.json()["content"].encode("utf-8")) <= 256
