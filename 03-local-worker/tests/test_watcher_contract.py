"""Valida o contrato compartilhado contracts/dedup_vectors.json (trava 11)."""

from __future__ import annotations

import json
from pathlib import Path

from app.watcher.deterministic_parser import canonical_url, dedup_key, normalize_text, sha256_hex

VECTORS_PATH = Path(__file__).resolve().parents[2] / "contracts" / "dedup_vectors.json"


def _load_vectors() -> dict:
    return json.loads(VECTORS_PATH.read_text(encoding="utf-8"))


def test_normalize_text_matches_contract() -> None:
    vectors = _load_vectors()["normalize_text"]
    assert vectors
    for case in vectors:
        assert normalize_text(case["in"]) == case["out"]


def test_canonical_url_matches_contract() -> None:
    vectors = _load_vectors()["canonical_url"]
    assert vectors
    for case in vectors:
        assert canonical_url(case["in"]) == case["out"]


def test_sha256_hex_matches_contract() -> None:
    vectors = _load_vectors()["sha256_hex"]
    assert vectors
    for case in vectors:
        assert sha256_hex(case["in"]) == case["out"]


def test_dedup_key_matches_contract() -> None:
    vectors = _load_vectors()["dedup_key"]
    assert vectors
    for case in vectors:
        basis, key = dedup_key(case["text"], case["url"])
        assert basis == case["basis"]
        assert key == case["key"]
