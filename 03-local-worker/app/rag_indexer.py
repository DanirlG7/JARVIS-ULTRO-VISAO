# 03-local-worker/app/rag_indexer.py
import hashlib
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

import requests

from app.janitor.file_janitor import _check_abort
from app.security_paths import (
    is_ignored_vault_path,
    is_sensitive_secret_path,
    parse_obsidian_vaults,
    validate_allowed_path,
)

INDEXABLE_EXTENSIONS = frozenset({".md", ".markdown", ".txt"})
DEFAULT_EMBED_MODEL = "nomic-embed-text:latest"
FRONTMATTER_RE = re.compile(r"\A---\s*\r?\n(.*?)\r?\n---\s*(?:\r?\n|$)", re.DOTALL)
HEADING_RE = re.compile(r"^(#{1,4})\s+(.+?)\s*$")
TAG_RE = re.compile(r"(?<!\w)#([A-Za-zÀ-ÿ0-9_/-]{2,40})")
WIKILINK_RE = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]")


def _slugify_vault(name: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", (name or "").strip().lower()).strip("-")
    return cleaned[:40] or "vault"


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


def parse_obsidian_markdown(text: str, fallback_title: str = "") -> dict[str, Any]:
    """Extrai frontmatter YAML leve, #tags e [[wikilinks]] sem depender de PyYAML."""
    normalized = (text or "").replace("\r\n", "\n")
    title = fallback_title
    tags: list[str] = []
    body = normalized

    fm_match = FRONTMATTER_RE.match(normalized)
    if fm_match:
        fm_raw = fm_match.group(1)
        body = normalized[fm_match.end() :]
        in_tags_list = False
        for line in fm_raw.splitlines():
            stripped = line.strip()
            if not stripped:
                continue
            if in_tags_list and stripped.startswith("-"):
                tag_val = stripped[1:].strip().strip("\"'").lstrip("#")
                if tag_val:
                    tags.append(tag_val)
                continue
            in_tags_list = False
            if ":" not in stripped:
                continue
            key, val = stripped.split(":", 1)
            key_lower = key.strip().lower()
            val_clean = val.strip().strip("\"'")
            if key_lower == "title" and val_clean:
                title = val_clean
            elif key_lower == "tags":
                if not val_clean:
                    in_tags_list = True
                else:
                    bracketed = val_clean.strip("[]")
                    for part in re.split(r"[,;\s]+", bracketed):
                        cleaned_tag = part.strip().strip("\"'").lstrip("#")
                        if cleaned_tag:
                            tags.append(cleaned_tag)

    for match in TAG_RE.finditer(body):
        t = match.group(1)
        if t not in tags:
            tags.append(t)

    wikilinks: list[str] = []
    for match in WIKILINK_RE.finditer(body):
        link = match.group(1).strip()
        if link and link not in wikilinks:
            wikilinks.append(link)

    return {
        "title": title,
        "tags": tags[:12],
        "wikilinks": wikilinks[:12],
        "body": body.strip(),
    }


def chunk_markdown_obsidian(
    text: str,
    *,
    fallback_title: str = "",
    chunk_size: int = 800,
    overlap: int = 120,
) -> list[str]:
    """Divide Markdown preservando hierarquia de secoes (#..####), tags e wikilinks."""
    parsed = parse_obsidian_markdown(text, fallback_title=fallback_title)
    body = parsed["body"]
    if not body:
        return []

    tags: list[str] = parsed["tags"]
    title: str = parsed["title"]
    has_markdown_structure = bool(tags or parsed["wikilinks"] or HEADING_RE.search(body))
    if not has_markdown_structure:
        return chunk_text(body, chunk_size=chunk_size, overlap=overlap)

    sections: list[tuple[str, str]] = []
    heading_stack: list[tuple[int, str]] = []
    buf: list[str] = []

    def _flush() -> None:
        section_text = "\n".join(buf).strip()
        if section_text:
            crumbs = " > ".join(h for _, h in heading_stack)
            sections.append((crumbs, section_text))
        buf.clear()

    for line in body.splitlines():
        m = HEADING_RE.match(line)
        if m:
            _flush()
            level = len(m.group(1))
            heading_text = m.group(2).strip()
            while heading_stack and heading_stack[-1][0] >= level:
                heading_stack.pop()
            heading_stack.append((level, heading_text))
            buf.append(line)
        else:
            buf.append(line)
    _flush()

    if not sections:
        sections = [("", body)]

    meta_parts: list[str] = []
    if title:
        meta_parts.append(f"Nota: {title}")
    if tags:
        meta_parts.append("Tags: " + " ".join(f"#{t}" for t in tags[:6]))
    base_prefix = " | ".join(meta_parts)

    chunks: list[str] = []
    size = max(200, min(2000, chunk_size))
    for crumbs, sec_body in sections:
        header_parts = [base_prefix] if base_prefix else []
        if crumbs:
            header_parts.append(f"Secao: {crumbs}")
        header = f"[{' | '.join(header_parts)}]\n" if header_parts else ""
        available = max(180, size - len(header))
        for piece in chunk_text(sec_body, chunk_size=available, overlap=overlap):
            chunks.append(f"{header}{piece}".strip())
    return chunks


def _infer_pillar(file_path: Path, base_dir: Path, vault_prefix: str | None = None) -> str:
    try:
        rel = file_path.relative_to(base_dir)
        if vault_prefix:
            if len(rel.parts) >= 2:
                return f"obsidian:{vault_prefix}/{rel.parts[0]}"[:60]
            return f"obsidian:{vault_prefix}"[:60]
        if len(rel.parts) >= 2:
            return rel.parts[0][:60]
    except ValueError:
        pass
    return f"obsidian:{vault_prefix}"[:60] if vault_prefix else "geral"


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


def _resolve_index_base_and_prefix(resolved_dir: Path, allowed_roots: list[Path]) -> tuple[Path, str | None]:
    kb_root = _resolve_knowledge_base_root(resolved_dir, allowed_roots)
    if kb_root.name.lower() == "04-knowledge-base":
        return kb_root, None

    # Se estiver em subpasta de um vault Obsidian fora de 04-knowledge-base, resolve a raiz do vault
    for candidate in (resolved_dir, *resolved_dir.parents):
        try:
            if not any(candidate == r or candidate.is_relative_to(r) for r in allowed_roots):
                continue
            if (candidate / ".obsidian").is_dir():
                return candidate, _slugify_vault(candidate.name)
        except OSError:
            continue

    return resolved_dir, None


def _fetch_existing_hashes(core_url: str, api_key: str, prefix: str) -> dict[str, dict[int, str]]:
    try:
        resp = requests.get(
            f"{core_url.rstrip('/')}/api/internal/rag/hashes",
            params={"prefix": prefix} if prefix else None,
            headers={"X-API-Key": api_key},
            timeout=5,
        )
        if resp.status_code != 200:
            return {}
        data = resp.json()
        raw_hashes = data.get("hashes") if isinstance(data, dict) else None
        if not isinstance(raw_hashes, dict):
            return {}
        parsed: dict[str, dict[int, str]] = {}
        for fp, chunk_map in raw_hashes.items():
            if not isinstance(chunk_map, dict):
                continue
            inner: dict[int, str] = {}
            for k, v in chunk_map.items():
                try:
                    inner[int(k)] = str(v)
                except (TypeError, ValueError):
                    continue
            parsed[str(fp)] = inner
        return parsed
    except requests.RequestException:
        return {}


def _sync_active_files(
    core_url: str,
    api_key: str,
    prefix: str,
    active_files: list[dict[str, Any]],
) -> int:
    try:
        resp = requests.post(
            f"{core_url.rstrip('/')}/api/internal/rag/sync",
            json={"prefix": prefix, "activeFiles": active_files},
            headers={"X-API-Key": api_key},
            timeout=10,
        )
        if resp.status_code >= 400:
            return 0
        data = resp.json()
        if isinstance(data, dict):
            return int(data.get("deletedCount", 0))
    except (requests.RequestException, ValueError, TypeError):
        return 0
    return 0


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
    sync_remote: bool = False,
    should_abort: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    resolved_dir = validate_allowed_path(target_dir, allowed_roots, must_exist=True, expect_dir=True)
    path_base_root, vault_prefix = _resolve_index_base_and_prefix(resolved_dir, allowed_roots)

    sync_prefix = ""
    if vault_prefix:
        rel_sub = resolved_dir.relative_to(path_base_root).as_posix()
        sync_prefix = f"{vault_prefix}/" if rel_sub == "." else f"{vault_prefix}/{rel_sub}/"
    elif path_base_root.name.lower() == "04-knowledge-base" and resolved_dir != path_base_root:
        rel_sub = resolved_dir.relative_to(path_base_root).as_posix()
        sync_prefix = f"{rel_sub}/"

    existing_hashes = _fetch_existing_hashes(core_url, api_key, sync_prefix) if sync_remote else {}

    files_indexed = 0
    chunks_indexed = 0
    skipped_unchanged = 0
    skipped = 0
    active_files: list[dict[str, Any]] = []
    batch: list[dict[str, Any]] = []

    for candidate in sorted(resolved_dir.rglob("*")):
        _check_abort(should_abort)
        if (
            not candidate.is_file()
            or candidate.is_symlink()
            or is_sensitive_secret_path(candidate)
            or is_ignored_vault_path(candidate)
        ):
            continue
        if candidate.suffix.lower() not in INDEXABLE_EXTENSIONS:
            continue

        try:
            validate_allowed_path(candidate, allowed_roots, must_exist=True, expect_file=True)
            content = candidate.read_text(encoding="utf-8", errors="replace")
        except (OSError, PermissionError, ValueError, FileNotFoundError):
            skipped += 1
            continue

        if candidate.suffix.lower() in (".md", ".markdown"):
            pieces = chunk_markdown_obsidian(
                content,
                fallback_title=candidate.stem,
                chunk_size=chunk_size,
                overlap=overlap,
            )
        else:
            pieces = chunk_text(content, chunk_size=chunk_size, overlap=overlap)
        if not pieces:
            skipped += 1
            continue

        pillar = _infer_pillar(candidate, path_base_root, vault_prefix=vault_prefix)
        rel_raw = candidate.relative_to(path_base_root).as_posix()
        rel_path = f"{vault_prefix}/{rel_raw}" if vault_prefix else rel_raw
        file_hashes = existing_hashes.get(rel_path, {})
        active_files.append({"filePath": rel_path, "chunkCount": len(pieces)})

        for idx, piece in enumerate(pieces):
            _check_abort(should_abort)
            content_hash = hashlib.sha256(piece.encode("utf-8")).hexdigest()
            if sync_remote and file_hashes.get(idx) == content_hash:
                skipped_unchanged += 1
                continue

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

    deleted_orphans = 0
    if sync_remote:
        deleted_orphans = _sync_active_files(core_url, api_key, sync_prefix, active_files)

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
        "skipped_unchanged": skipped_unchanged,
        "deleted_orphans": deleted_orphans,
        "skipped": skipped,
    }


def index_all_obsidian_vaults(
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
    vaults = parse_obsidian_vaults(allowed_roots)
    if not vaults:
        raise ValueError("Nenhum vault Obsidian configurado em WORKER_ALLOWED_ROOTS")

    total_files = 0
    total_chunks = 0
    total_unchanged = 0
    total_deleted = 0
    total_skipped = 0
    vault_results: list[dict[str, Any]] = []

    for vault in vaults:
        _check_abort(should_abort)
        res = index_knowledge_directory(
            vault,
            allowed_roots=allowed_roots,
            ollama_url=ollama_url,
            core_url=core_url,
            api_key=api_key,
            embed_model=embed_model,
            chunk_size=chunk_size,
            overlap=overlap,
            sync_remote=True,
            should_abort=should_abort,
        )
        total_files += int(res.get("files_indexed", 0))
        total_chunks += int(res.get("chunks_indexed", 0))
        total_unchanged += int(res.get("skipped_unchanged", 0))
        total_deleted += int(res.get("deleted_orphans", 0))
        total_skipped += int(res.get("skipped", 0))
        vault_results.append(res)

    return {
        "mode": "ALL_VAULTS",
        "vaults_count": len(vaults),
        "files_indexed": total_files,
        "chunks_indexed": total_chunks,
        "skipped_unchanged": total_unchanged,
        "deleted_orphans": total_deleted,
        "skipped": total_skipped,
        "vaults": vault_results,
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
