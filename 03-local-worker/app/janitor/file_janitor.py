# 03-local-worker/app/janitor/file_janitor.py
import hashlib
import json
import shutil
from collections import defaultdict
from collections.abc import Callable
from pathlib import Path


def sha256_file(path: Path) -> str:
    """Calcula SHA-256 de um arquivo em blocos de 64 KiB."""
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _check_abort(should_abort: Callable[[], bool] | None) -> None:
    if should_abort is not None and should_abort():
        raise RuntimeError("ABORTED_BY_GOVERNOR")


def find_duplicates(
    target: Path,
    should_abort: Callable[[], bool] | None = None,
    exclude_dir: Path | None = None,
) -> dict[str, list[Path]]:
    """Agrupa arquivos duplicados por tamanho e SHA-256 sem seguir symlinks."""
    exclude_resolved: Path | None = None
    if exclude_dir is not None:
        try:
            exclude_resolved = exclude_dir.resolve()
        except OSError:
            exclude_resolved = None

    by_size: dict[int, list[Path]] = defaultdict(list)
    for p in target.rglob("*"):
        _check_abort(should_abort)
        if exclude_resolved is not None:
            try:
                if p.resolve().is_relative_to(exclude_resolved):
                    continue
            except OSError:
                continue
        if p.is_file() and not p.is_symlink():
            try:
                by_size[p.stat().st_size].append(p)
            except OSError:
                continue

    by_hash: dict[str, list[Path]] = defaultdict(list)
    for size, files in by_size.items():
        if size == 0 or len(files) < 2:
            continue
        for f in files:
            _check_abort(should_abort)
            try:
                by_hash[sha256_file(f)].append(f)
            except OSError:
                continue

    return {h: fs for h, fs in by_hash.items() if len(fs) > 1}


def quarantine_duplicates(
    target: Path,
    quarantine: Path,
    dry_run: bool = True,
    should_abort: Callable[[], bool] | None = None,
) -> list[dict]:
    """Gera manifest.json e, quando dry_run=False, move duplicatas para quarentena."""
    quarantine.mkdir(parents=True, exist_ok=True)
    manifest: list[dict] = []

    for h, files in find_duplicates(
        target,
        should_abort=should_abort,
        exclude_dir=quarantine,
    ).items():
        keep, *extras = sorted(files, key=lambda p: p.stat().st_mtime)
        for i, f in enumerate(extras):
            dest = quarantine / f"{h[:8]}_{i}_{f.name}"
            manifest.append(
                {
                    "original": str(f),
                    "moved_to": str(dest),
                    "kept": str(keep),
                }
            )
            if not dry_run:
                _check_abort(should_abort)
                shutil.move(str(f), str(dest))

    (quarantine / "manifest.json").write_text(
        json.dumps(manifest, indent=2),
        encoding="utf-8",
    )
    return manifest
