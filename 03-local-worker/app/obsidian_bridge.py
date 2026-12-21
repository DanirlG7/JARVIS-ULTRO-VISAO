# 03-local-worker/app/obsidian_bridge.py
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from pydantic import BaseModel, Field

from app.ollama_proxy import ensure_inference_state_allowed
from app.rag_indexer import parse_obsidian_markdown
from app.security_paths import (
    is_ignored_vault_path,
    is_sensitive_secret_path,
    parse_allowed_roots,
    parse_obsidian_vaults,
    resolve_obsidian_write_root,
    validate_allowed_path,
)

try:
    CUIABA_TZ = ZoneInfo("America/Cuiaba")
except Exception:  # pragma: no cover - fallback Windows sem tzdata
    CUIABA_TZ = timezone(timedelta(hours=-4))

VALID_FILENAME_RE = re.compile(r'[<>:"/\\|?*\x00-\x1f]+')
SAFE_FOLDER_PART_RE = re.compile(r"^[A-Za-z0-9À-ÿ _.-]{1,64}$")
SAFE_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class ObsidianVaultInfo(BaseModel):
    name: str
    path: str
    note_count: int
    is_write_root: bool


class ObsidianStatusResponse(BaseModel):
    ok: bool
    state: str
    write_root: str
    vaults: list[ObsidianVaultInfo]


class ObsidianSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=300)
    max_results: int = Field(default=10, ge=1, le=30)
    vault_name: str | None = Field(default=None, max_length=80)


class ObsidianNoteMatch(BaseModel):
    vault: str
    title: str
    relative_path: str
    full_path: str
    tags: list[str]
    wikilinks: list[str]
    snippet: str
    modified_at: str
    score: int


class ObsidianSearchResponse(BaseModel):
    query: str
    state: str
    total_scanned: int
    matches: list[ObsidianNoteMatch]


class ObsidianWriteNoteRequest(BaseModel):
    folder: str = Field(default="06-Projetos", max_length=160)
    filename: str = Field(..., min_length=1, max_length=120)
    title: str | None = Field(default=None, max_length=160)
    content: str = Field(..., min_length=1, max_length=60000)
    tags: list[str] = Field(default_factory=list, max_length=12)
    wikilinks: list[str] = Field(default_factory=list, max_length=12)
    mode: Literal["append", "create_only", "create_or_replace", "upsert_section"] = "append"
    section_heading: str | None = Field(default=None, max_length=120)
    source: str = Field(default="jarvis", max_length=40)


class ObsidianDailyAppendRequest(BaseModel):
    heading: str = Field(default="Registro J.A.R.V.I.S.", min_length=1, max_length=120)
    content: str = Field(..., min_length=1, max_length=30000)
    date: str | None = Field(default=None, max_length=10)
    tags: list[str] = Field(default_factory=list, max_length=10)
    source: str = Field(default="jarvis", max_length=40)


class ObsidianWriteResult(BaseModel):
    ok: bool
    action: str
    relative_path: str
    full_path: str
    bytes_written: int
    created: bool
    state: str


def _now_cuiaba() -> datetime:
    return datetime.now(tz=CUIABA_TZ)


def _sanitize_filename(raw_name: str) -> str:
    base = Path(raw_name.strip()).name
    if base.lower().endswith(".md"):
        base = base[:-3]
    cleaned = VALID_FILENAME_RE.sub("-", base).strip(" .")
    if not cleaned:
        raise HTTPException(status_code=400, detail="Nome de arquivo invalido para nota Obsidian")
    return f"{cleaned[:110]}.md"


def _resolve_target_folder(write_root: Path, raw_folder: str, roots: list[Path]) -> Path:
    normalized = (raw_folder or "").replace("\\", "/").strip("/")
    if not normalized or normalized == ".":
        return write_root
    parts = [p for p in normalized.split("/") if p]
    target = write_root
    for part in parts:
        if part in (".", "..") or part.startswith(".") or not SAFE_FOLDER_PART_RE.match(part):
            raise HTTPException(status_code=400, detail="Pasta de destino invalida no vault Obsidian")
        target = target / part
    if is_ignored_vault_path(target) or is_sensitive_secret_path(target):
        raise HTTPException(status_code=403, detail="Pasta reservada bloqueada para escrita no vault")
    target.mkdir(parents=True, exist_ok=True)
    try:
        return validate_allowed_path(target, roots, must_exist=True, expect_dir=True)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


def _normalize_tags(raw_tags: list[str]) -> list[str]:
    clean: list[str] = []
    for t in raw_tags:
        val = re.sub(r"[^A-Za-z0-9À-ÿ_/-]+", "", (t or "").strip().lstrip("#"))
        if val and val not in clean:
            clean.append(val)
    return clean[:12]


def _normalize_wikilinks(raw_links: list[str]) -> list[str]:
    clean: list[str] = []
    for link in raw_links:
        val = (link or "").strip().strip("[]")
        if val and val not in clean:
            clean.append(f"[[{val}]]")
    return clean[:12]


def _count_markdown_notes(vault_dir: Path) -> int:
    total = 0
    for p in vault_dir.rglob("*.md"):
        if not p.is_file() or p.is_symlink():
            continue
        if is_ignored_vault_path(p) or is_sensitive_secret_path(p):
            continue
        total += 1
    return total


def get_obsidian_status(
    current_state: str,
    allowed_roots: list[Path] | None = None,
) -> ObsidianStatusResponse:
    state = ensure_inference_state_allowed(current_state)
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    vaults = parse_obsidian_vaults(roots)
    try:
        write_root = resolve_obsidian_write_root(roots)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    infos: list[ObsidianVaultInfo] = []
    for vault in vaults:
        infos.append(
            ObsidianVaultInfo(
                name=vault.name,
                path=str(vault),
                note_count=_count_markdown_notes(vault),
                is_write_root=vault.resolve(strict=False) == write_root.resolve(strict=False),
            )
        )

    return ObsidianStatusResponse(
        ok=True,
        state=state,
        write_root=str(write_root),
        vaults=infos,
    )


def search_obsidian_vaults(
    req: ObsidianSearchRequest,
    current_state: str,
    allowed_roots: list[Path] | None = None,
) -> ObsidianSearchResponse:
    state = ensure_inference_state_allowed(current_state)
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    vaults = parse_obsidian_vaults(roots)
    if not vaults:
        raise HTTPException(status_code=403, detail="Nenhum vault Obsidian autorizado em WORKER_ALLOWED_ROOTS")

    filter_vault = (req.vault_name or "").strip().lower()
    raw_query = req.query.strip()
    terms = [t.lower() for t in re.split(r"\s+", raw_query) if len(t.strip()) >= 2]
    if not terms:
        terms = [raw_query.lower()]

    matches: list[ObsidianNoteMatch] = []
    scanned = 0

    for vault in vaults:
        if filter_vault and vault.name.lower() != filter_vault:
            continue
        for md_file in sorted(vault.rglob("*.md")):
            if not md_file.is_file() or md_file.is_symlink():
                continue
            if is_ignored_vault_path(md_file) or is_sensitive_secret_path(md_file):
                continue
            try:
                validate_allowed_path(md_file, roots, must_exist=True, expect_file=True)
                text = md_file.read_text(encoding="utf-8", errors="replace")
            except (OSError, PermissionError, FileNotFoundError, ValueError):
                continue

            scanned += 1
            parsed = parse_obsidian_markdown(text, fallback_title=md_file.stem)
            title = str(parsed["title"] or md_file.stem)
            tags = [str(t) for t in parsed["tags"]]
            wikilinks = [str(w) for w in parsed["wikilinks"]]
            body = str(parsed["body"] or "")

            title_lower = title.lower()
            path_lower = md_file.relative_to(vault).as_posix().lower()
            tags_lower = " ".join(f"#{t.lower()}" for t in tags)
            links_lower = " ".join(w.lower() for w in wikilinks)
            body_lower = body.lower()

            score = 0
            for term in terms:
                clean_term = term.lstrip("#")
                if term in title_lower or term in path_lower:
                    score += 50
                if clean_term and clean_term in tags_lower:
                    score += 35
                if clean_term and clean_term in links_lower:
                    score += 25
                hits = body_lower.count(term)
                if hits > 0:
                    score += min(50, hits * 10)

            if score <= 0:
                continue

            snippet = _extract_snippet(body, terms)
            mtime = datetime.fromtimestamp(md_file.stat().st_mtime, tz=timezone.utc).isoformat()
            matches.append(
                ObsidianNoteMatch(
                    vault=vault.name,
                    title=title,
                    relative_path=md_file.relative_to(vault).as_posix(),
                    full_path=str(md_file),
                    tags=tags,
                    wikilinks=wikilinks,
                    snippet=snippet,
                    modified_at=mtime,
                    score=score,
                )
            )

    matches.sort(key=lambda m: (-m.score, m.relative_path.lower()))
    return ObsidianSearchResponse(
        query=raw_query,
        state=state,
        total_scanned=scanned,
        matches=matches[: req.max_results],
    )


def _extract_snippet(body: str, terms: list[str], max_len: int = 280) -> str:
    clean = re.sub(r"\s+", " ", body).strip()
    if not clean:
        return ""
    lower = clean.lower()
    idx = -1
    for term in terms:
        pos = lower.find(term)
        if pos >= 0 and (idx < 0 or pos < idx):
            idx = pos
    if idx < 0:
        return clean[:max_len] + ("..." if len(clean) > max_len else "")
    start = max(0, idx - 70)
    end = min(len(clean), start + max_len)
    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(clean) else ""
    return f"{prefix}{clean[start:end].strip()}{suffix}"


def _build_frontmatter(title: str, source: str, tags: list[str], updated_iso: str) -> str:
    lines = [
        "---",
        f'title: "{title.replace(chr(34), "")}"',
        f"source: {source}",
        f"updated_at: {updated_iso}",
    ]
    if tags:
        lines.append("tags:")
        for tag in tags:
            lines.append(f"  - {tag}")
    lines.append("---")
    return "\n".join(lines)


def write_obsidian_note(
    req: ObsidianWriteNoteRequest,
    current_state: str,
    allowed_roots: list[Path] | None = None,
) -> ObsidianWriteResult:
    state = ensure_inference_state_allowed(current_state)
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    try:
        write_root = resolve_obsidian_write_root(roots)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    target_dir = _resolve_target_folder(write_root, req.folder, roots)
    filename = _sanitize_filename(req.filename)
    note_path = target_dir / filename
    try:
        validate_allowed_path(note_path, roots)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    if is_ignored_vault_path(note_path) or is_sensitive_secret_path(note_path):
        raise HTTPException(status_code=403, detail="Caminho protegido bloqueado para escrita")

    now = _now_cuiaba()
    now_iso = now.isoformat(timespec="seconds")
    note_title = (req.title or Path(filename).stem).strip()
    tags = _normalize_tags(req.tags)
    wikilinks = _normalize_wikilinks(req.wikilinks)
    body_text = req.content.strip()
    if wikilinks:
        body_text = f"{body_text}\n\nRelacionados: {' · '.join(wikilinks)}"

    existed = note_path.exists()
    if existed and req.mode == "create_only":
        raise HTTPException(status_code=409, detail="Nota ja existe e mode=create_only")

    if not existed or req.mode == "create_or_replace":
        frontmatter = _build_frontmatter(note_title, req.source, tags, now_iso)
        final_text = f"{frontmatter}\n\n# {note_title}\n\n{body_text}\n"
        action_label = "CREATED" if not existed else "REPLACED"
    elif req.mode == "upsert_section" and req.section_heading:
        existing_text = note_path.read_text(encoding="utf-8", errors="replace")
        final_text = _upsert_markdown_section(existing_text, req.section_heading.strip(), body_text)
        action_label = "UPSERTED_SECTION"
    else:
        existing_text = note_path.read_text(encoding="utf-8", errors="replace").rstrip()
        stamp = now.strftime("%d/%m/%Y %H:%M")
        section = f"## [{stamp}] {req.section_heading.strip()}" if req.section_heading else f"## Registro ({stamp})"
        final_text = f"{existing_text}\n\n{section}\n\n{body_text}\n"
        action_label = "APPENDED"

    note_path.write_text(final_text, encoding="utf-8")
    rel_path = note_path.relative_to(write_root).as_posix()
    return ObsidianWriteResult(
        ok=True,
        action=action_label,
        relative_path=rel_path,
        full_path=str(note_path),
        bytes_written=len(final_text.encode("utf-8")),
        created=not existed,
        state=state,
    )


def _upsert_markdown_section(existing_text: str, heading: str, body_text: str) -> str:
    pattern = re.compile(rf"(?ms)^##\s+{re.escape(heading)}\s*\n.*?(?=^##\s|\Z)")
    replacement = f"## {heading}\n\n{body_text.strip()}\n\n"
    if pattern.search(existing_text):
        return pattern.sub(lambda _: replacement, existing_text, count=1).rstrip() + "\n"
    return f"{existing_text.rstrip()}\n\n## {heading}\n\n{body_text.strip()}\n"


def append_daily_note(
    req: ObsidianDailyAppendRequest,
    current_state: str,
    allowed_roots: list[Path] | None = None,
) -> ObsidianWriteResult:
    state = ensure_inference_state_allowed(current_state)
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    try:
        write_root = resolve_obsidian_write_root(roots)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    now = _now_cuiaba()
    if req.date:
        if not SAFE_DATE_RE.match(req.date.strip()):
            raise HTTPException(status_code=400, detail="Data invalida; use YYYY-MM-DD")
        date_str = req.date.strip()
    else:
        date_str = now.strftime("%Y-%m-%d")

    daily_dir = _resolve_target_folder(write_root, "00-Entrada-e-Diario", roots)
    daily_file = daily_dir / f"{date_str}.md"
    try:
        validate_allowed_path(daily_file, roots)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc

    tags = _normalize_tags(["diario", *req.tags])
    existed = daily_file.exists()
    if not existed:
        frontmatter = _build_frontmatter(date_str, req.source, tags, now.isoformat(timespec="seconds"))
        base_text = (
            f"{frontmatter}\n\n"
            f"# {date_str}\n\n"
            "## Foco do Dia\n- [ ] \n\n"
            "## Notas e Capturas\n- \n\n"
            "## Briefings & Registro J.A.R.V.I.S.\n"
        )
    else:
        base_text = daily_file.read_text(encoding="utf-8", errors="replace").rstrip() + "\n"

    time_label = now.strftime("%H:%M")
    entry = f"\n### [{time_label}] {req.heading.strip()}\n\n{req.content.strip()}\n"
    final_text = f"{base_text.rstrip()}\n{entry}"
    daily_file.write_text(final_text, encoding="utf-8")

    rel_path = daily_file.relative_to(write_root).as_posix()
    return ObsidianWriteResult(
        ok=True,
        action="DAILY_CREATED_AND_APPENDED" if not existed else "DAILY_APPENDED",
        relative_path=rel_path,
        full_path=str(daily_file),
        bytes_written=len(final_text.encode("utf-8")),
        created=not existed,
        state=state,
    )
