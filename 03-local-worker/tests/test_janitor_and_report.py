# 03-local-worker/tests/test_janitor_and_report.py
import json
import os

from app.janitor.file_janitor import quarantine_duplicates
from app.software_factory.report_generator import write_ultron_report


def test_quarantine_duplicates_dry_run_and_move(tmp_path):
    target = tmp_path / "files"
    target.mkdir()
    oldest = target / "oldest.txt"
    duplicate = target / "duplicate.txt"
    unique = target / "unique.txt"

    oldest.write_text("mesmo-conteudo", encoding="utf-8")
    duplicate.write_text("mesmo-conteudo", encoding="utf-8")
    unique.write_text("conteudo-unico", encoding="utf-8")

    os.utime(oldest, (1_700_000_000, 1_700_000_000))
    os.utime(duplicate, (1_700_000_100, 1_700_000_100))

    quarantine = tmp_path / "quarantine"
    dry_manifest = quarantine_duplicates(target, quarantine, dry_run=True)

    assert len(dry_manifest) == 1
    assert dry_manifest[0]["kept"] == str(oldest)
    assert dry_manifest[0]["original"] == str(duplicate)
    assert oldest.exists() and duplicate.exists() and unique.exists()
    assert (quarantine / "manifest.json").exists()

    real_manifest = quarantine_duplicates(target, quarantine, dry_run=False)
    assert len(real_manifest) == 1
    assert oldest.exists()
    assert unique.exists()
    assert not duplicate.exists()

    saved = json.loads((quarantine / "manifest.json").read_text(encoding="utf-8"))
    assert len(saved) == 1


def test_write_ultron_report(tmp_path):
    report = write_ultron_report(
        project_dir=tmp_path / "projeto",
        project_name="Mark II",
        prompt="Criar worker nativo",
        delivered="FastAPI + Governador + Poller",
        next_evolution="Adicionar RAG na Sprint 6",
    )
    assert report.exists()
    text = report.read_text(encoding="utf-8")
    assert "# ULTRON TECHNICAL REPORT - Mark II" in text
    assert "## 1. Solicitacao original" in text
    assert "## 2. Arquitetura e artefatos entregues" in text
    assert "## 3. Diretrizes de evolucao (Mark II - auditoria U.L.T.R.O.N.)" in text
