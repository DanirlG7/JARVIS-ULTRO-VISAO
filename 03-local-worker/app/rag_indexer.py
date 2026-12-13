# 03-local-worker/app/rag_indexer.py
import hashlib
from collections.abc import Callable
from pathlib import Path
from typing import Any

import requests

from app.janitor.file_janitor import _check_abort
from app.security_paths import is_sensitive_secret_path, validate_allowed_path

INDEXABLE_EXTENSIONS = frozenset({".md", ".markdown", ".txt"})
DEFAULT_EMBED_MODEL = "nomic-embed-text:latest"


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 120) -> list[str]:
    clean = (text or "").strip()
    if not clean:
        return []
    size = max(200, min(2000, chunk_size))
    step = max(50, size - max(0, min(overlap, size // 2)))
    chunks: list[str] = []
    start = 0
    while start < len(clean):
        piece = clean[start : start + size].strip()
        if piece:
            chunks.append(piece)
        if start + size >= len(clean):
            break
        start += step
    return chunks


def _infer_pillar(file_path: Path, base_dir: Path) -> str:
    try:
        rel = file_path.relative_to(base_dir)
        if len(rel.parts) >= 2:
            return rel.parts[0][:60]
    except ValueError:
        pass
    return "geral"


def _resolve_knowledge_base_root(resolved_dir: Path, allowed_roots: list[Path]) -> Path:
    for root in allowed_roots:
        try:
            resolved_root = root.resolve(strict=False)
            if resolved_dir == resolved_root or resolved_dir.is_relative_to(resolved_root):
                if resolved_root.name.lower() == "04-knowledge-base":
                    return resolved_root
                for candidate in (resolved_dir, *resolved_dir.parents):
                    if candidate.name.lower() == "04-knowledge-base" and (
                        candidate == resolved_root or candidate.is_relative_to(resolved_root)
                    ):
                        return candidate
        except OSError:
            continue
    return resolved_dir


def index_knowledge_directory(
    target_dir: Path,
    *,
    allowed_roots: list[Path],
    ollama_url: str,
    core_url: str,
    api_key: str,
    embed_model: str = DEFAULT_EMBED_MODEL,
    chunk_size: int = 800,
    overlap: int = 120,
    should_abort: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    resolved_dir = validate_allowed_path(target_dir, allowed_roots, must_exist=True, expect_dir=True)
    path_base_root = _resolve_knowledge_base_root(resolved_dir, allowed_roots)

    files_indexed = 0
    chunks_indexed = 0
    skipped = 0
    batch: list[dict[str, Any]] = []

    for candidate in sorted(resolved_dir.rglob("*")):
        _check_abort(should_abort)
        if not candidate.is_file() or candidate.is_symlink() or is_sensitive_secret_path(candidate):
            continue
        if candidate.suffix.lower() not in INDEXABLE_EXTENSIONS:
            continue

        try:
            validate_allowed_path(candidate, allowed_roots, must_exist=True, expect_file=True)
            content = candidate.read_text(encoding="utf-8", errors="replace")
        except (OSError, PermissionError, ValueError, FileNotFoundError):
            skipped += 1
            continue

        pieces = chunk_text(content, chunk_size=chunk_size, overlap=overlap)
        if not pieces:
            skipped += 1
            continue

        pillar = _infer_pillar(candidate, path_base_root)
        rel_path = candidate.relative_to(path_base_root).as_posix()

        for idx, piece in enumerate(pieces):
            _check_abort(should_abort)
            resp = requests.post(
                f"{ollama_url.rstrip('/')}/api/embed",
                json={"model": embed_model, "input": piece},
                timeout=20,
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"OLLAMA_EMBED_HTTP_{resp.status_code}")
            data = resp.json()
            vector = None
            if isinstance(data, dict):
                embs = data.get("embeddings")
                if isinstance(embs, list) and embs and isinstance(embs[0], list):
                    vector = embs[0]
                elif isinstance(data.get("embedding"), list):
                    vector = data["embedding"]
            if not vector or len(vector) != 768:
                raise RuntimeError("OLLAMA_EMBED_INVALID_VECTOR")

            content_hash = hashlib.sha256(piece.encode("utf-8")).hexdigest()
            batch.append(
                {
                    "pillar": pillar,
                    "filePath": rel_path,
                    "chunkIndex": idx,
                    "contentChunk": piece,
                    "contentHash": content_hash,
                    "embedding": [float(v) for v in vector],
                }
            )
            chunks_indexed += 1

            if len(batch) >= 10:
                _flush_batch(core_url, api_key, batch)
                batch.clear()

        files_indexed += 1

    if batch:
        _flush_batch(core_url, api_key, batch)

    if chunks_indexed > 0:
        try:
            requests.post(
                f"{ollama_url.rstrip('/')}/api/embed",
                json={"model": embed_model, "input": "unload", "keep_alive": 0},
                timeout=3,
            )
        except requests.RequestException:
            pass

    return {
        "target_dir": str(resolved_dir),
        "files_indexed": files_indexed,
        "chunks_indexed": chunks_indexed,
        "skipped": skipped,
    }


def _flush_batch(core_url: str, api_key: str, chunks: list[dict[str, Any]]) -> None:
    resp = requests.post(
        f"{core_url.rstrip('/')}/api/internal/rag/upsert",
        json={"chunks": chunks},
        headers={"X-API-Key": api_key},
        timeout=20,
    )
    if resp.status_code >= 400:
        raise RuntimeError(f"CORE_RAG_UPSERT_HTTP_{resp.status_code}")
