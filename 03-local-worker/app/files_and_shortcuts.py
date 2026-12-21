# 03-local-worker/app/files_and_shortcuts.py
import os
import re
import subprocess
import webbrowser
import zlib
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse

from fastapi import HTTPException
from pydantic import BaseModel, Field

from app.ollama_proxy import ensure_inference_state_allowed
from app.security_paths import (
    is_ignored_vault_path,
    is_sensitive_secret_path,
    parse_allowed_roots,
    parse_obsidian_vaults,
    validate_allowed_path,
)

READABLE_TEXT_EXTENSIONS = frozenset(
    {
        ".txt",
        ".md",
        ".markdown",
        ".json",
        ".csv",
        ".tsv",
        ".log",
        ".xml",
        ".ofx",
        ".html",
        ".htm",
        ".yml",
        ".yaml",
        ".ini",
        ".py",
        ".java",
        ".ts",
        ".tsx",
        ".sql",
    }
)
SAFE_OPEN_EXTENSIONS = READABLE_TEXT_EXTENSIONS | frozenset(
    {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".xlsx", ".docx"}
)
ALLOWED_SHORTCUT_ACTIONS = frozenset(
    {
        "OPEN_ALLOWED_DIR",
        "OPEN_ALLOWED_FILE",
        "OPEN_ALLOWED_URL",
        "LAUNCH_ALLOWED_APP",
        "OPEN_OBSIDIAN_NOTE",
    }
)


class FileListRequest(BaseModel):
    path: str = Field(..., min_length=1, max_length=500)
    max_entries: int = Field(default=50, ge=1, le=200)


class FileEntry(BaseModel):
    name: str
    path: str
    is_dir: bool
    size_bytes: int
    modified_at: str
    ext: str


class FileListResponse(BaseModel):
    path: str
    entries: list[FileEntry]
    truncated: bool
    state: str


class FileReadRequest(BaseModel):
    path: str = Field(..., min_length=1, max_length=500)
    max_bytes: int | None = Field(default=None, ge=256, le=131072)


class FileReadResponse(BaseModel):
    path: str
    name: str
    ext: str
    size_bytes: int
    truncated: bool
    content: str
    state: str


class ShortcutRunRequest(BaseModel):
    action: str = Field(..., min_length=1, max_length=60)
    target: str = Field(..., min_length=1, max_length=500)


class ShortcutRunResponse(BaseModel):
    ok: bool
    action: str
    target: str
    detail: str
    state: str


def _extract_pdf_text_stdlib(data: bytes) -> str:
    """Extrator leve de texto em PDF sem dependencias externas (tenta pypdf se disponivel)."""
    try:
        import io
        import pypdf  # type: ignore[import-not-found]

        reader = pypdf.PdfReader(io.BytesIO(data))
        pages = [page.extract_text() or "" for page in reader.pages[:25]]
        joined = "\n".join(p.strip() for p in pages if p and p.strip())
        if joined:
            return joined
    except Exception:
        pass

    chunks: list[str] = []
    for match in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", data, flags=re.DOTALL):
        raw_stream = match.group(1)
        decompressed = raw_stream
        try:
            decompressed = zlib.decompress(raw_stream)
        except zlib.error:
            pass
        for lit in re.finditer(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)", decompressed):
            raw_tok = lit.group(1)
            raw_tok = raw_tok.replace(rb"\(", b"(").replace(rb"\)", b")").replace(rb"\\", b"\\")
            text = raw_tok.decode("utf-8", errors="ignore").strip()
            if text and any(ch.isalnum() for ch in text):
                chunks.append(text)
    if chunks:
        return " ".join(chunks)

    ascii_runs = re.findall(rb"[A-Za-z0-9.,:/@$_ -]{5,}", data)
    return " ".join(run.decode("latin-1", errors="ignore").strip() for run in ascii_runs[:200])


def list_allowed_directory(
    req: FileListRequest,
    current_state: str,
    allowed_roots: list[Path] | None = None,
) -> FileListResponse:
    state = ensure_inference_state_allowed(current_state)
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    try:
        resolved_dir = validate_allowed_path(req.path, roots, must_exist=True, expect_dir=True)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except (FileNotFoundError, NotADirectoryError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    collected: list[FileEntry] = []
    truncated = False
    try:
        items = sorted(resolved_dir.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except OSError as exc:
        raise HTTPException(status_code=403, detail="Sem permissao para listar diretorio") from exc

    for item in items:
        if is_sensitive_secret_path(item) or is_ignored_vault_path(item):
            continue
        if item.is_symlink():
            try:
                validate_allowed_path(item.resolve(strict=False), roots)
            except (PermissionError, FileNotFoundError, NotADirectoryError, ValueError):
                continue
        try:
            stat = item.stat()
            is_dir = item.is_dir()
        except OSError:
            continue

        if len(collected) >= req.max_entries:
            truncated = True
            break

        mtime = datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat()
        collected.append(
            FileEntry(
                name=item.name,
                path=str(item),
                is_dir=is_dir,
                size_bytes=0 if is_dir else int(stat.st_size),
                modified_at=mtime,
                ext="" if is_dir else item.suffix.lower(),
            )
        )

    return FileListResponse(
        path=str(resolved_dir),
        entries=collected,
        truncated=truncated,
        state=state,
    )


def read_allowed_file(
    req: FileReadRequest,
    current_state: str,
    default_max_bytes: int = 32768,
    allowed_roots: list[Path] | None = None,
) -> FileReadResponse:
    state = ensure_inference_state_allowed(current_state)
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    try:
        resolved_file = validate_allowed_path(req.path, roots, must_exist=True, expect_file=True)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    ext = resolved_file.suffix.lower()
    if ext not in READABLE_TEXT_EXTENSIONS and ext != ".pdf":
        raise HTTPException(status_code=400, detail=f"Extensao nao suportada para leitura: {ext or 'sem_extensao'}")

    limit = min(req.max_bytes or default_max_bytes, 131072)
    try:
        file_size = int(resolved_file.stat().st_size)
        if ext == ".pdf":
            with resolved_file.open("rb") as fh:
                raw_bytes = fh.read(2 * 1024 * 1024)
            extracted = _extract_pdf_text_stdlib(raw_bytes).strip()
            encoded = extracted.encode("utf-8")
            truncated = len(encoded) > limit
            content = encoded[:limit].decode("utf-8", errors="ignore")
        else:
            with resolved_file.open("rb") as fh:
                raw_bytes = fh.read(limit + 1)
            truncated = len(raw_bytes) > limit
            content = raw_bytes[:limit].decode("utf-8", errors="replace")
    except OSError as exc:
        raise HTTPException(status_code=500, detail="Falha ao ler arquivo autorizado") from exc

    return FileReadResponse(
        path=str(resolved_file),
        name=resolved_file.name,
        ext=ext,
        size_bytes=file_size,
        truncated=truncated,
        content=content,
        state=state,
    )


def parse_allowed_apps(raw_value: str | None = None) -> dict[str, str]:
    raw = os.getenv("WORKER_ALLOWED_APPS", "") if raw_value is None else raw_value
    apps: dict[str, str] = {}
    for entry in raw.split(";"):
        if "=" not in entry:
            continue
        alias, exe = entry.split("=", 1)
        clean_alias = alias.strip().lower()
        clean_exe = exe.strip()
        if clean_alias and clean_exe and not any(ch in clean_exe for ch in ("&", "|", ";", ">", "<")):
            apps[clean_alias] = clean_exe
    return apps


def parse_allowed_urls(raw_value: str | None = None) -> list[str]:
    raw = os.getenv("WORKER_ALLOWED_URLS", "") if raw_value is None else raw_value
    urls: list[str] = []
    for entry in raw.split(";"):
        cleaned = entry.strip()
        if not cleaned:
            continue
        parsed = urlparse(cleaned)
        if parsed.scheme == "https" and parsed.netloc:
            urls.append(cleaned.rstrip("/"))
    return urls


def run_safe_shortcut(
    req: ShortcutRunRequest,
    current_state: str,
    allowed_roots: list[Path] | None = None,
    allowed_apps: dict[str, str] | None = None,
    allowed_urls: list[str] | None = None,
    launcher: Callable[[str, str], None] | None = None,
) -> ShortcutRunResponse:
    state = ensure_inference_state_allowed(current_state)
    action = req.action.strip().upper()
    if action not in ALLOWED_SHORTCUT_ACTIONS:
        raise HTTPException(status_code=400, detail=f"Atalho '{action}' fora da allowlist")

    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    apps = parse_allowed_apps() if allowed_apps is None else allowed_apps
    urls = parse_allowed_urls() if allowed_urls is None else allowed_urls
    target = req.target.strip()

    def _default_launch(kind: str, cmd_target: str) -> None:
        if kind in ("DIR", "FILE"):
            if hasattr(os, "startfile"):
                os.startfile(cmd_target)  # type: ignore[attr-defined]
            else:
                subprocess.Popen(["xdg-open", cmd_target])
        elif kind == "URL":
            webbrowser.open(cmd_target, new=2)
        elif kind == "APP":
            subprocess.Popen([cmd_target], shell=False)

    exec_fn = launcher or _default_launch

    if action == "OPEN_ALLOWED_DIR":
        try:
            resolved = validate_allowed_path(target, roots, must_exist=True, expect_dir=True)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except (FileNotFoundError, NotADirectoryError) as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        exec_fn("DIR", str(resolved))
        return ShortcutRunResponse(ok=True, action=action, target=str(resolved), detail="Pasta aberta", state=state)

    if action == "OPEN_ALLOWED_FILE":
        try:
            resolved = validate_allowed_path(target, roots, must_exist=True, expect_file=True)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if resolved.suffix.lower() not in SAFE_OPEN_EXTENSIONS:
            raise HTTPException(status_code=400, detail="Extensao bloqueada para abertura via atalho")
        exec_fn("FILE", str(resolved))
        return ShortcutRunResponse(ok=True, action=action, target=str(resolved), detail="Arquivo aberto", state=state)

    if action == "OPEN_ALLOWED_URL":
        parsed = urlparse(target)
        if parsed.scheme != "https" or not parsed.netloc:
            raise HTTPException(status_code=400, detail="Somente URLs HTTPS validas sao permitidas")
        if not urls:
            raise HTTPException(status_code=403, detail="WORKER_ALLOWED_URLS nao configurada (fail-closed)")
        normalized = target.rstrip("/")
        if not any(normalized == prefix or normalized.startswith(prefix + "/") for prefix in urls):
            raise HTTPException(status_code=403, detail="URL fora de WORKER_ALLOWED_URLS")
        exec_fn("URL", target)
        return ShortcutRunResponse(ok=True, action=action, target=target, detail="URL aberta no navegador", state=state)

    if action == "OPEN_OBSIDIAN_NOTE":
        try:
            resolved = validate_allowed_path(target, roots, must_exist=True, expect_file=True)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        if resolved.suffix.lower() not in (".md", ".markdown") or is_ignored_vault_path(resolved):
            raise HTTPException(status_code=400, detail="Somente notas Markdown validas podem ser abertas no Obsidian")
        obsidian_uri = None
        for vault in parse_obsidian_vaults(roots):
            try:
                rel_note = resolved.relative_to(vault).as_posix()
                obsidian_uri = f"obsidian://open?vault={quote(vault.name, safe='')}&file={quote(rel_note, safe='/')}"
                break
            except ValueError:
                continue
        if obsidian_uri is None:
            obsidian_uri = f"obsidian://open?path={quote(str(resolved), safe='')}"
        exec_fn("URL", obsidian_uri)
        return ShortcutRunResponse(
            ok=True,
            action=action,
            target=str(resolved),
            detail="Nota aberta no Obsidian",
            state=state,
        )

    # LAUNCH_ALLOWED_APP
    alias_key = target.lower()
    if alias_key not in apps:
        raise HTTPException(status_code=403, detail="Aplicativo fora de WORKER_ALLOWED_APPS")
    exe_path = apps[alias_key]
    exec_fn("APP", exe_path)
    return ShortcutRunResponse(ok=True, action=action, target=alias_key, detail=f"App '{alias_key}' iniciado", state=state)
