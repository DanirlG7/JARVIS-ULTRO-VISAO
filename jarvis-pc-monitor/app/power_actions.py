from __future__ import annotations

import subprocess

KNOWN_PLAN_ALIASES = {
    "equilibrado": "381b4222-f694-41f0-9685-ff5bb260df2e",
    "balanced": "381b4222-f694-41f0-9685-ff5bb260df2e",
    "alto desempenho": "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
    "high performance": "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
    "economia de energia": "a1841308-3541-4fab-bc81-f71556f20b4a",
    "power saver": "a1841308-3541-4fab-bc81-f71556f20b4a",
}


def set_power_plan(target_guid_or_name: str, available_plans: list[dict[str, str]] | None = None) -> tuple[bool, str]:
    """Safely switch active Windows power scheme using powercfg /setactive."""
    cleaned = target_guid_or_name.strip()
    target_guid = ""

    if available_plans:
        for plan in available_plans:
            if plan["guid"].lower() == cleaned.lower() or plan["name"].lower() == cleaned.lower():
                target_guid = plan["guid"]
                break

    if not target_guid:
        target_guid = KNOWN_PLAN_ALIASES.get(cleaned.lower(), cleaned)

    if len(target_guid) != 36 or "-" not in target_guid:
        return False, f"Plano de energia invalido: {target_guid_or_name}"

    try:
        proc = subprocess.run(
            ["powercfg", "/setactive", target_guid],
            capture_output=True,
            timeout=5,
            creationflags=0x08000000,
        )
        if proc.returncode == 0:
            return True, f"Plano alterado para {target_guid}"
        raw_err = proc.stderr or proc.stdout or b""
        err = raw_err.decode("cp850", errors="replace").strip()
        return False, err or f"powercfg retornou codigo {proc.returncode}"
    except Exception as exc:
        return False, str(exc)
