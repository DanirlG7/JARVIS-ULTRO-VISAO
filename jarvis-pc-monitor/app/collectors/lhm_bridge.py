from __future__ import annotations

import json
import os
import re
import time
import urllib.request
from dataclasses import dataclass, field

from app.models import FanReading

_NUM_RE = re.compile(r"(-?\d+(?:[.,]\d+)?)")


def _parse_float(value: str | None) -> float | None:
    if not value:
        return None
    m = _NUM_RE.search(value)
    if not m:
        return None
    return float(m.group(1).replace(",", "."))


@dataclass
class LhmReadings:
    """Subset of extra thermal and chassis fan sensors from LibreHardwareMonitor."""

    connected: bool = False
    cpu_temp_c: float | None = None
    cpu_power_watts: float | None = None
    chassis_fans: list[FanReading] = field(default_factory=list)


def parse_lhm_tree(node: dict) -> LhmReadings:
    """Extract CPU temperature/power and motherboard fan RPMs from LHM JSON tree."""
    result = LhmReadings(connected=True)

    def walk(item: dict, path: list[str]) -> None:
        text = str(item.get("Text", ""))
        val_str = str(item.get("Value", ""))
        lower_path = " / ".join(path + [text]).lower()

        if "temperatures" in lower_path and ("tctl" in lower_path or "package" in lower_path or "ccd1" in lower_path):
            parsed = _parse_float(val_str)
            if parsed is not None and (result.cpu_temp_c is None or "tctl" in lower_path or "package" in lower_path):
                result.cpu_temp_c = round(parsed, 1)

        if "powers" in lower_path and ("package" in lower_path or "cpu" in lower_path) and "gpu" not in lower_path:
            parsed = _parse_float(val_str)
            if parsed is not None and result.cpu_power_watts is None:
                result.cpu_power_watts = round(parsed, 1)

        if "fans" in lower_path and "rpm" in val_str.lower() and "radeon" not in lower_path and "gpu" not in lower_path:
            parsed = _parse_float(val_str)
            if parsed is not None:
                result.chassis_fans.append(FanReading(name=text, rpm=int(round(parsed))))

        for child in item.get("Children", []) or []:
            walk(child, path + [text])

    walk(node, [])
    return result


class LibreHardwareMonitorBridge:
    """Optional non-blocking reader for LibreHardwareMonitor Remote Web Server JSON."""

    def __init__(self, url: str | None = None) -> None:
        self.url = url or os.getenv("JARVIS_LHM_URL", "http://127.0.0.1:8085/data.json")
        self._last_fail_ts: float = 0.0

    def read(self) -> LhmReadings:
        """Fetch sensor tree when LHM web server is active; back off 10s when offline."""
        now = time.monotonic()
        if self._last_fail_ts and (now - self._last_fail_ts) < 10.0:
            return LhmReadings(connected=False)

        try:
            with urllib.request.urlopen(self.url, timeout=0.25) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            self._last_fail_ts = 0.0
            return parse_lhm_tree(data)
        except Exception:
            self._last_fail_ts = now
            return LhmReadings(connected=False)
