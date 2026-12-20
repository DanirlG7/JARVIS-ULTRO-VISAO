"""Testes do parser deterministico, schemas estritos, OCR fallback e WORKER_INBOUND_TOKEN."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.watcher import (
    OcrResult,
    ParsedJobPosting,
    extract_jsonld_job_postings,
    extract_links,
    extract_text_from_image_bytes,
    html_to_text,
    parse_job_html,
)


def test_parse_job_html_prefers_jsonld_and_strips_tracking() -> None:
    html = """
    <html>
      <head>
        <title>Ignorado</title>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org/",
            "@type": "JobPosting",
            "title": "Engenheiro Java 21",
            "hiringOrganization": {"@type": "Organization", "name": "Acme Tech"},
            "jobLocation": {"@type": "Place", "address": {"addressLocality": "Cuiaba", "addressRegion": "MT"}},
            "url": "https://jobs.acme.com/vaga/123/?utm_source=gmail&ref=alert",
            "description": "<p>Spring Boot 3 e <b>PostgreSQL</b>.</p>"
          }
        </script>
      </head>
      <body>
        <p>Contato: recrutamento@acme.com</p>
        <a href="https://jobs.acme.com/apply">Aplicar</a>
        <a href="javascript:void(0)">Ignorar</a>
      </body>
    </html>
    """
    posting = parse_job_html(html)
    assert posting.source == "jsonld"
    assert posting.title == "Engenheiro Java 21"
    assert posting.company == "Acme Tech"
    assert posting.location == "Cuiaba, MT"
    assert posting.canonical_url == "https://jobs.acme.com/vaga/123"
    assert "Spring Boot 3" in posting.description_text
    assert posting.emails == ["recrutamento@acme.com"]
    assert posting.links == ["https://jobs.acme.com/apply"]
    assert len(posting.content_hash) == 64


def test_parse_job_html_tolerates_invalid_jsonld_and_falls_back_to_h1() -> None:
    html = """
    <html>
      <head>
        <script type="application/ld+json">{ invalid json</script>
        <style>.x { color: red; }</style>
      </head>
      <body>
        <h1>Desenvolvedor Backend Remoto</h1>
        <p>Java e FastAPI</p>
      </body>
    </html>
    """
    assert extract_jsonld_job_postings(html) == []
    assert "color: red" not in html_to_text(html)
    posting = parse_job_html(html, source_url="https://example.com/vagas/1?utm_medium=email")
    assert posting.source == "html"
    assert posting.title == "Desenvolvedor Backend Remoto"
    assert posting.canonical_url == "https://example.com/vagas/1"


def test_schemas_are_strict_and_forbid_extra() -> None:
    with pytest.raises(ValidationError):
        ParsedJobPosting(
            title="Dev",
            source="html",
            content_hash="not-a-sha256",
        )
    with pytest.raises(ValidationError):
        OcrResult(ok=False, engine="none", text="", extra_field="forbidden")  # type: ignore[call-arg]


def test_ocr_extractor_safe_fallback_never_raises() -> None:
    empty = extract_text_from_image_bytes(b"")
    assert empty.ok is False
    assert empty.engine == "none"
    assert empty.reason == "empty_input"

    too_big = extract_text_from_image_bytes(b"x" * (10 * 1024 * 1024 + 1))
    assert too_big.ok is False
    assert too_big.reason == "image_too_large"

    corrupted = extract_text_from_image_bytes(b"not-an-image")
    assert corrupted.ok is False
    assert corrupted.engine == "none"


def test_inbound_token_separates_core_to_worker_auth(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("WORKER_API_KEY", "outbound-key-0123456789abcdef")
    monkeypatch.setenv("WORKER_INBOUND_TOKEN", "inbound-tok-fedcba9876543210")
    monkeypatch.setenv("WORKER_DISABLE_BACKGROUND_LOOPS", "1")

    with TestClient(app) as client:
        # WORKER_API_KEY rejeitada quando WORKER_INBOUND_TOKEN esta configurado
        r_old = client.get("/state", headers={"X-API-Key": "outbound-key-0123456789abcdef"})
        assert r_old.status_code == 401

        # WORKER_INBOUND_TOKEN aceita
        r_new = client.get("/state", headers={"X-API-Key": "inbound-tok-fedcba9876543210"})
        assert r_new.status_code == 200
        assert "state" in r_new.json()


def test_extract_links_dedupes_http_only() -> None:
    html = '<a href="https://a.com/1">1</a><a href="https://a.com/1">dup</a><a href="mailto:x@y.com">m</a>'
    assert extract_links(html) == ["https://a.com/1"]
