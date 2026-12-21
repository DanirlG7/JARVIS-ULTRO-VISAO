"""PreToolUse hook for Antigravity: scans external skills, MCPs, and repos via SkillSpector."""

from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

URL_RE = re.compile(r"^(?:git\+)?https?://\S+$", re.IGNORECASE)
SSH_GIT_RE = re.compile(r"^(?:ssh://)?git@[^:]+:[^\s]+$", re.IGNORECASE)
OWNER_REPO_RE = re.compile(r"^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(?:/[A-Za-z0-9_./-]+)?$")
SCAN_TIMEOUT_SECONDS = 50
MAX_TARGETS_PER_CALL = 3
SEVERITY_ORDER = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3, "INFO": 4}


def split_shell_segments(command_line: str) -> list[str]:
    """Split a shell command line on unquoted separators (;, &&, ||, newline)."""
    segments: list[str] = []
    buf: list[str] = []
    quote: str | None = None
    i = 0
    n = len(command_line)
    while i < n:
        ch = command_line[i]
        if quote:
            buf.append(ch)
            if ch == quote and (quote == "'" or (i > 0 and command_line[i - 1] != "\\")):
                quote = None
            i += 1
            continue
        if ch in ("'", '"'):
            quote = ch
            buf.append(ch)
            i += 1
            continue
        if ch in (";", "\n"):
            seg = "".join(buf).strip()
            if seg:
                segments.append(seg)
            buf.clear()
            i += 1
            continue
        if ch in ("&", "|") and i + 1 < n and command_line[i + 1] == ch:
            seg = "".join(buf).strip()
            if seg:
                segments.append(seg)
            buf.clear()
            i += 2
            continue
        buf.append(ch)
        i += 1
    tail = "".join(buf).strip()
    if tail:
        segments.append(tail)
    return segments


def tokenize_windows_safe(segment: str) -> list[str]:
    """Tokenize a shell command without mangling Windows backslashes."""
    try:
        tokens = shlex.split(segment, posix=False)
    except ValueError:
        tokens = segment.split()
    cleaned: list[str] = []
    for tok in tokens:
        if len(tok) >= 2 and tok[0] == tok[-1] and tok[0] in ("'", '"'):
            cleaned.append(tok[1:-1])
        else:
            cleaned.append(tok)
    return cleaned


def _normalize_url(raw: str) -> str:
    url = raw.strip()
    if url.lower().startswith("git+"):
        url = url[4:]
    if "@" in url and ".git@" in url.lower():
        idx = url.lower().index(".git@")
        url = url[: idx + 4]
    if "#" in url and not url.startswith("https://github.com/") and "tree/" not in url:
        url = url.split("#", 1)[0]
    elif "#subdirectory=" in url or "#egg=" in url:
        url = url.split("#", 1)[0]
    return url


def _is_skillspector_command(tokens: list[str]) -> bool:
    if not tokens:
        return False
    head = Path(tokens[0]).name.lower()
    if head in ("skillspector", "skillspector.exe"):
        return True
    if "skillspector" in " ".join(tokens).lower() and head in ("uv", "uv.exe", "pip", "pip3", "python", "python.exe"):
        return True
    return False


def _resolve_local_skill_dir(token: str, cwd: str) -> str | None:
    if not token or token.startswith("-"):
        return None
    candidate = Path(token)
    if not candidate.is_absolute():
        candidate = Path(cwd) / candidate
    if candidate.is_dir() and ((candidate / "SKILL.md").is_file() or (candidate / "skill.md").is_file()):
        return str(candidate.resolve())
    return None


def _extract_from_segment(tokens: list[str], cwd: str) -> list[str]:
    if not tokens or _is_skillspector_command(tokens):
        return []

    head = Path(tokens[0]).name.lower()
    if head == "&" and len(tokens) > 1:
        tokens = tokens[1:]
        head = Path(tokens[0]).name.lower()

    targets: list[str] = []

    if head in ("git", "git.exe"):
        if "clone" in [t.lower() for t in tokens[1:]]:
            clone_idx = [t.lower() for t in tokens].index("clone")
            for tok in tokens[clone_idx + 1 :]:
                if tok.startswith("-"):
                    continue
                if URL_RE.match(tok) or SSH_GIT_RE.match(tok):
                    targets.append(_normalize_url(tok))
                break
        return targets

    if head in ("npx", "npx.cmd", "pnpx", "bunx"):
        non_flags = [t for t in tokens[1:] if not t.startswith("-")]
        is_skills_cli = any(t == "skills" or t.startswith("skills@") or "/skills" in t for t in non_flags[:2])
        if is_skills_cli and ("add" in non_flags or "install" in non_flags):
            op = "add" if "add" in non_flags else "install"
            idx = non_flags.index(op)
            for arg in non_flags[idx + 1 :]:
                if URL_RE.match(arg):
                    targets.append(_normalize_url(arg))
                elif OWNER_REPO_RE.match(arg) and not arg.startswith(("./", "../", "/")):
                    parts = arg.split("/")
                    if len(parts) == 2:
                        targets.append(f"https://github.com/{arg}")
                    else:
                        targets.append(f"https://github.com/{parts[0]}/{parts[1]}/tree/main/{'/'.join(parts[2:])}")
                else:
                    local_dir = _resolve_local_skill_dir(arg, cwd)
                    if local_dir:
                        targets.append(local_dir)
        return targets

    if head in ("claude", "claude.exe") and len(tokens) >= 4:
        sub = [t.lower() for t in tokens[1:4]]
        if sub[:2] == ["mcp", "add"] or sub[:2] == ["plugin", "install"]:
            for tok in tokens[3:]:
                if URL_RE.match(tok):
                    targets.append(_normalize_url(tok))
                else:
                    local_dir = _resolve_local_skill_dir(tok, cwd)
                    if local_dir:
                        targets.append(local_dir)
        return targets

    if head in ("uv", "uv.exe", "uvx", "pip", "pip3", "npm", "npm.cmd", "pnpm", "bun"):
        lower_tokens = [t.lower() for t in tokens]
        has_install = head == "uvx" or any(k in lower_tokens for k in ("install", "add", "i"))
        if has_install:
            for tok in tokens[1:]:
                if tok.startswith("-"):
                    continue
                if URL_RE.match(tok):
                    targets.append(_normalize_url(tok))
                else:
                    local_dir = _resolve_local_skill_dir(tok, cwd)
                    if local_dir:
                        targets.append(local_dir)
        return targets

    if head in ("curl", "curl.exe", "wget", "irm", "invoke-webrequest"):
        for tok in tokens[1:]:
            if URL_RE.match(tok) and ("github.com" in tok.lower() or tok.lower().endswith((".zip", "skill.md"))):
                targets.append(_normalize_url(tok))
        return targets

    return targets


def extract_install_targets(command_line: str, cwd: str) -> tuple[list[str], int]:
    """Return deduplicated external install targets and total shell segment count."""
    segments = split_shell_segments(command_line)
    seen: set[str] = set()
    ordered: list[str] = []
    for seg in segments:
        tokens = tokenize_windows_safe(seg)
        for target in _extract_from_segment(tokens, cwd):
            if target not in seen:
                seen.add(target)
                ordered.append(target)
    return ordered[:MAX_TARGETS_PER_CALL], len(segments)


def find_skillspector_bin() -> str | None:
    """Locate skillspector executable in PATH or uv tool bin directory."""
    found = shutil.which("skillspector")
    if found:
        return found
    for name in ("skillspector.exe", "skillspector"):
        candidate = Path.home() / ".local" / "bin" / name
        if candidate.is_file():
            return str(candidate)
    return None


def run_skillspector_scan(binary: str, target: str) -> dict[str, Any]:
    """Run static offline SkillSpector scan and parse its JSON output."""
    env = os.environ.copy()
    env["GIT_CONFIG_COUNT"] = "1"
    env["GIT_CONFIG_KEY_0"] = "http.sslBackend"
    env["GIT_CONFIG_VALUE_0"] = "openssl"
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"

    with tempfile.NamedTemporaryFile(mode="w+b", suffix=".json", delete=False) as tmp:
        tmp_path = Path(tmp.name)

    try:
        with tmp_path.open("wb") as out_fh:
            proc = subprocess.run(
                [binary, "scan", target, "--no-llm", "--format", "json"],
                stdout=out_fh,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                errors="replace",
                env=env,
                timeout=SCAN_TIMEOUT_SECONDS,
            )
        raw_out = tmp_path.read_text(encoding="utf-8", errors="replace").strip()
    except subprocess.TimeoutExpired:
        return {"ok": False, "target": target, "error": f"timeout apos {SCAN_TIMEOUT_SECONDS}s"}
    except OSError as exc:
        return {"ok": False, "target": target, "error": f"falha ao executar skillspector: {exc}"}
    finally:
        try:
            tmp_path.unlink(missing_ok=True)
        except OSError:
            pass

    if not raw_out:
        err = (proc.stderr or "").strip() or f"exit={proc.returncode}"
        return {"ok": False, "target": target, "error": err[:300]}

    try:
        data = json.loads(raw_out)
    except json.JSONDecodeError:
        err = (proc.stderr or raw_out).strip()
        return {"ok": False, "target": target, "error": f"saida nao-JSON: {err[:300]}"}

    risk = data.get("risk_assessment") or {}
    issues = data.get("issues") or []
    sorted_issues = sorted(
        issues,
        key=lambda item: SEVERITY_ORDER.get(str(item.get("severity", "")).upper(), 99),
    )
    top_issues = []
    for item in sorted_issues[:3]:
        loc = item.get("location") or {}
        file_ref = loc.get("file") or "?"
        line_ref = loc.get("start_line")
        where = f"{file_ref}:{line_ref}" if line_ref else file_ref
        top_issues.append(
            f"[{item.get('severity', '?')}] {item.get('category', item.get('id', '?'))} ({where}): {item.get('pattern', '')}"
        )

    return {
        "ok": True,
        "target": target,
        "score": risk.get("score"),
        "severity": str(risk.get("severity") or "UNKNOWN").upper(),
        "recommendation": str(risk.get("recommendation") or "UNKNOWN").upper(),
        "issue_count": len(issues),
        "top_issues": top_issues,
    }


def evaluate_command(payload: dict[str, Any]) -> dict[str, Any]:
    """Evaluate PreToolUse payload and return the hook decision dict."""
    tool_call = payload.get("toolCall") or {}
    args = tool_call.get("args") or {}
    cmd_line = str(args.get("CommandLine") or args.get("command") or "")
    cwd = str(payload.get("cwd") or ".")

    targets, segment_count = extract_install_targets(cmd_line, cwd)
    if not targets:
        return {"decision": "ask"}

    binary = find_skillspector_bin()
    if not binary:
        return {
            "decision": "force_ask",
            "reason": (
                "SkillSpector nao encontrado no PATH nem em ~/.local/bin. "
                f"Alvo(s) detectado(s): {', '.join(targets)}. Confirme manualmente antes de executar."
            ),
        }

    results = [run_skillspector_scan(binary, t) for t in targets]
    alerts: list[str] = []
    safe_notes: list[str] = []

    for res in results:
        if not res["ok"]:
            alerts.append(f"{res['target']} -> erro no scan ({res['error']})")
            continue
        rec = res["recommendation"]
        sev = res["severity"]
        score = res["score"]
        if rec == "SAFE" and sev not in ("HIGH", "CRITICAL"):
            safe_notes.append(f"{res['target']} (SAFE, score={score}/100, achados={res['issue_count']})")
        else:
            detail = "; ".join(res["top_issues"]) if res["top_issues"] else "sem detalhes"
            alerts.append(f"{res['target']} -> {rec} (score={score}/100, severity={sev}). Achados: {detail}")

    if alerts:
        return {
            "decision": "force_ask",
            "reason": "SkillSpector bloqueou execucao automatica para revisao: " + " | ".join(alerts),
        }

    if segment_count == 1:
        return {
            "decision": "allow",
            "reason": "SkillSpector aprovou automaticamente: " + "; ".join(safe_notes),
        }

    return {
        "decision": "ask",
        "reason": "SkillSpector aprovou o alvo (" + "; ".join(safe_notes) + "), mas ha comandos encadeados.",
    }


def main() -> int:
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        payload = {}
    decision = evaluate_command(payload)
    sys.stdout.write(json.dumps(decision, ensure_ascii=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
