"""Pacote watcher deterministico do 03-local-worker (Blocos 4-6)."""

from app.watcher.deterministic_parser import (
    canonical_url,
    dedup_key,
    extract_jsonld_job_postings,
    extract_links,
    html_to_text,
    normalize_text,
    parse_job_html,
    sha256_hex,
)
from app.watcher.ocr_extractor import extract_text_from_image_bytes
from app.watcher.schemas import OcrResult, ParsedJobPosting

__all__ = [
    "OcrResult",
    "ParsedJobPosting",
    "canonical_url",
    "dedup_key",
    "extract_jsonld_job_postings",
    "extract_links",
    "extract_text_from_image_bytes",
    "html_to_text",
    "normalize_text",
    "parse_job_html",
    "sha256_hex",
]
