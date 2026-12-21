# 03-local-worker/app/security_paths.py
import os
from pathlib import Path

FORBIDDEN_SYSTEM_PATHS = (
    Path("C:/Windows"),
    Path("C:/Program Files"),
    Path("C:/Program Files (x86)"),
    Path("C:/ProgramData"),
    Path("/etc"),
    Path("/usr"),
    Path("/bin"),
    Path("/sbin"),
)

SENSITIVE_EXACT_NAMES = frozenset({".env", "rclone.conf"})
SENSITIVE_PREFIXES = (".env.", "credentials", "token", "id_rsa")
SENSITIVE_EXTENSIONS = frozenset({".key", ".pem", ".pfx", ".p12"})
SENSITIVE_DIR_NAMES = frozenset({".git", "05-integrations-vault"})
IGNORED_VAULT_DIR_NAMES = frozenset(
    {
        ".obsidian",
        ".trash",
        ".smart-env",
        ".copilot",
        ".claudian",
        ".opencode",
        "node_modules",
        ".venv",
        "target",
        "__pycache__",
        "99-anexos",
    }
)


def _norm(path: Path) -> str:
    return os.path.normcase(str(path))


def _is_relative_case_safe(child: Path, parent: Path) -> bool:
    child_norm = _norm(child)
    parent_norm = _norm(parent)
    if child_norm == parent_norm:
        return True
    prefix = parent_norm if parent_norm.endswith(os.sep) else parent_norm + os.sep
    return child_norm.startswith(prefix)


def is_forbidden_system_path(target: Path) -> bool:
    try:
        resolved = target.resolve(strict=False)
    except OSError:
        return True

    if len(resolved.parts) <= 1:
        return True

    for forbidden in FORBIDDEN_SYSTEM_PATHS:
        try:
            resolved_forbidden = forbidden.resolve(strict=False)
        except OSError:
            resolved_forbidden = forbidden
        if _is_relative_case_safe(resolved, resolved_forbidden):
            return True
    return False


def is_sensitive_secret_path(target: Path) -> bool:
    try:
        resolved = target.resolve(strict=False)
    except OSError:
        return True

    for part in resolved.parts:
        if part.lower() in SENSITIVE_DIR_NAMES:
            return True

    name_lower = resolved.name.lower()
    if name_lower in SENSITIVE_EXACT_NAMES:
        return True
    if name_lower != ".env.example":
        for prefix in SENSITIVE_PREFIXES:
            if name_lower.startswith(prefix):
                return True
    if resolved.suffix.lower() in SENSITIVE_EXTENSIONS:
        return True
    return False


def _has_symlink_escape(raw_path: Path, allowed_roots: list[Path]) -> bool:
    """Bloqueia symlinks/junctions que apontem para fora das raizes autorizadas."""
    probe = raw_path
    while True:
        try:
            if probe.is_symlink():
                resolved_link = probe.resolve(strict=False)
                if not any(_is_relative_case_safe(resolved_link, root) for root in allowed_roots):
                    return True
        except OSError:
            return True
        parent = probe.parent
        if parent == probe:
            break
        probe = parent
    return False


def parse_allowed_roots(raw_value: str | None = None) -> list[Path]:
    raw = os.getenv("WORKER_ALLOWED_ROOTS", "") if raw_value is None else raw_value
    roots: list[Path] = []
    for entry in raw.split(";"):
        cleaned = entry.strip()
        if not cleaned:
            continue
        candidate = Path(cleaned)
        if not candidate.is_absolute():
            continue
        try:
            resolved = candidate.resolve(strict=False)
        except OSError:
            continue
        if is_forbidden_system_path(resolved) or is_sensitive_secret_path(resolved):
            continue
        roots.append(resolved)
    return roots


def validate_allowed_path(
    raw_path: str | Path,
    allowed_roots: list[Path] | None = None,
    *,
    must_exist: bool = False,
    expect_dir: bool = False,
    expect_file: bool = False,
) -> Path:
    """Valida que o caminho esta estritamente contido em WORKER_ALLOWED_ROOTS (fail-closed)."""
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    if not roots:
        raise PermissionError("WORKER_ALLOWED_ROOTS nao configurada (fail-closed)")

    if isinstance(raw_path, str):
        stripped = raw_path.strip()
        if not stripped or "\x00" in stripped:
            raise ValueError("Caminho invalido ou vazio")
        candidate = Path(stripped)
    else:
        candidate = raw_path

    if not candidate.is_absolute():
        raise PermissionError("Caminho relativo nao permitido fora de WORKER_ALLOWED_ROOTS")

    if _has_symlink_escape(candidate, roots):
        raise PermissionError("Symlink fora de WORKER_ALLOWED_ROOTS bloqueado")

    try:
        resolved = candidate.resolve(strict=False)
    except OSError as exc:
        raise PermissionError("Nao foi possivel resolver o caminho") from exc

    if is_forbidden_system_path(resolved):
        raise PermissionError("Caminho de sistema bloqueado")
    if is_sensitive_secret_path(resolved):
        raise PermissionError("Arquivo ou pasta de segredo bloqueado")
    if not any(_is_relative_case_safe(resolved, root) for root in roots):
        raise PermissionError("Caminho fora de WORKER_ALLOWED_ROOTS")

    if must_exist and not resolved.exists():
        raise FileNotFoundError("Caminho nao encontrado")
    if expect_dir and (not resolved.exists() or not resolved.is_dir()):
        raise NotADirectoryError("Diretorio nao encontrado")
    if expect_file and (not resolved.exists() or not resolved.is_file()):
        raise FileNotFoundError("Arquivo nao encontrado")

    return resolved


def is_ignored_vault_path(target: Path) -> bool:
    """Ignora metadados internos de IDE/Obsidian (.obsidian, .trash, node_modules, etc.)."""
    try:
        resolved = target.resolve(strict=False)
    except OSError:
        return True
    for part in resolved.parts:
        if part.lower() in IGNORED_VAULT_DIR_NAMES:
            return True
    return False


def parse_obsidian_vaults(
    allowed_roots: list[Path] | None = None,
    raw_value: str | None = None,
) -> list[Path]:
    """Resolve vaults Obsidian autorizados estritamente dentro de WORKER_ALLOWED_ROOTS."""
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    if not roots:
        return []

    raw = os.getenv("OBSIDIAN_VAULT_PATHS", "") if raw_value is None else raw_value
    vaults: list[Path] = []
    seen: set[str] = set()

    if raw.strip():
        for entry in raw.split(";"):
            cleaned = entry.strip()
            if not cleaned:
                continue
            try:
                resolved = validate_allowed_path(cleaned, roots, must_exist=True, expect_dir=True)
            except (PermissionError, FileNotFoundError, NotADirectoryError, ValueError):
                continue
            if is_ignored_vault_path(resolved):
                continue
            key = _norm(resolved)
            if key not in seen:
                seen.add(key)
                vaults.append(resolved)
        return vaults

    for root in roots:
        if not root.exists() or not root.is_dir() or is_ignored_vault_path(root):
            continue
        is_obsidian_or_kb = root.name.lower() == "04-knowledge-base" or (root / ".obsidian").is_dir()
        if is_obsidian_or_kb:
            key = _norm(root)
            if key not in seen:
                seen.add(key)
                vaults.append(root)

    if not vaults:
        for root in roots:
            if root.exists() and root.is_dir() and not is_ignored_vault_path(root):
                key = _norm(root)
                if key not in seen:
                    seen.add(key)
                    vaults.append(root)

    return vaults


def resolve_obsidian_write_root(
    allowed_roots: list[Path] | None = None,
    raw_value: str | None = None,
) -> Path:
    """Resolve a raiz de escrita segura no Obsidian dentro de WORKER_ALLOWED_ROOTS."""
    roots = parse_allowed_roots() if allowed_roots is None else allowed_roots
    if not roots:
        raise PermissionError("WORKER_ALLOWED_ROOTS nao configurada (fail-closed)")

    raw = os.getenv("OBSIDIAN_WRITE_ROOT", "") if raw_value is None else raw_value
    if raw.strip():
        resolved = validate_allowed_path(raw.strip(), roots, must_exist=True, expect_dir=True)
        if is_ignored_vault_path(resolved):
            raise PermissionError("OBSIDIAN_WRITE_ROOT nao pode apontar para pasta interna ignorada")
        return resolved

    vaults = parse_obsidian_vaults(roots)
    for vault in vaults:
        if vault.name.lower() == "04-knowledge-base":
            return vault
    if vaults:
        return vaults[0]
    raise PermissionError("Nenhum vault Obsidian disponivel em WORKER_ALLOWED_ROOTS")
