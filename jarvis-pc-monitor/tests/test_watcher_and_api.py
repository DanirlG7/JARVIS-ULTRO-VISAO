from __future__ import annotations

from datetime import datetime, timedelta, timezone
import re
from fastapi.testclient import TestClient
import pytest
from starlette.websockets import WebSocketDisconnect

from app.collectors.amd_adl import resolve_vram_usage
from app.collectors.lhm_bridge import parse_lhm_tree
from app.collectors.win32_system import (
    _decode_console,
    filter_and_group_processes,
    parse_gpu_memory_counters,
    parse_power_plans,
)
from app.main import create_app
from app.models import (
    AutonomyConfig,
    CpuMetrics,
    DiskMetrics,
    GpuMetrics,
    MemoryMetrics,
    PowerPlanInfo,
    ProcessInfo,
    TelemetrySnapshot,
)
from app.process_actions import classify_process, close_processes_safely
from app.storage import TelemetryStore
from app.watcher import AutonomousWatcher


def _make_snapshot(
    cpu_pct: float = 12.0,
    gpu_pct: int = 4,
    gpu_temp: int = 42,
    gpu_hotspot: int = 44,
    gpu_rpm: int = 0,
    ram_pct: float = 55.0,
    disk_free_gb: float = 100.0,
    plan_name: str = "Equilibrado",
) -> TelemetrySnapshot:
    return TelemetrySnapshot(
        timestamp="2026-12-11T09:30:00-04:00",
        uptime_seconds=3600,
        cpu=CpuMetrics(
            name="AMD Ryzen 5 5600 6-Core Processor",
            logical_cores=12,
            utilization_pct=cpu_pct,
            current_mhz=3501,
            max_mhz=3501,
        ),
        gpu=GpuMetrics(
            available=True,
            source="mock-adl",
            name="AMD Radeon RX 6600",
            vram_total_mb=8176,
            vram_used_mb=1500,
            vram_percent=18.3,
            utilization_pct=gpu_pct,
            temp_edge_c=gpu_temp,
            temp_hotspot_c=gpu_hotspot,
            fan_rpm=gpu_rpm,
            fan_pct=0 if gpu_rpm == 0 else 45,
            core_clock_mhz=100,
            mem_clock_mhz=1074,
            power_watts=15,
        ),
        memory=MemoryMetrics(total_gb=16.0, used_gb=8.8, available_gb=7.2, percent=ram_pct),
        disks=[DiskMetrics(mount="C:", total_gb=475.9, used_gb=475.9 - disk_free_gb, free_gb=disk_free_gb, percent=round(((475.9 - disk_free_gb) / 475.9) * 100, 1))],
        top_processes=[
            ProcessInfo(pid=1234, name="python.exe", ram_mb=120.0, cpu_pct=3.5, vram_mb=12.0),
            ProcessInfo(pid=1848, name="dwm.exe", ram_mb=0.0, cpu_pct=1.0, vram_mb=420.5, vram_shared_mb=95.0),
            ProcessInfo(pid=5001, name="chrome.exe", ram_mb=600.0, cpu_pct=0.5, vram_mb=140.0),
            ProcessInfo(pid=5002, name="chrome.exe", ram_mb=350.0, cpu_pct=0.2, vram_mb=0.0),
        ],
        power_plan=PowerPlanInfo(guid="381b4222-f694-41f0-9685-ff5bb260df2e", name=plan_name),
    )


class _FakeAggregator:
    def __init__(self, snap: TelemetrySnapshot | None = None) -> None:
        self.snap = snap or _make_snapshot()

    def collect(self, force_power_refresh: bool = False) -> TelemetrySnapshot:
        return self.snap

    def close(self) -> None:
        return


def test_parse_power_plans_pt_br():
    active = "GUID do Esquema de Energia: 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c  (Alto desempenho)"
    listing = (
        "GUID do Esquema de Energia: 381b4222-f694-41f0-9685-ff5bb260df2e  (Equilibrado)\n"
        "GUID do Esquema de Energia: 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c  (Alto desempenho) *\n"
    )
    parsed = parse_power_plans(active, listing)
    assert parsed.name == "Alto desempenho"
    assert len(parsed.available_plans) == 2
    assert _decode_console(b"Desempenho M\xa0ximo") == "Desempenho Máximo"


def test_parse_lhm_tree_extracts_cpu_and_chassis_fans():
    tree = {
        "Text": "DESKTOP",
        "Children": [
            {
                "Text": "AMD Ryzen 5 5600",
                "Children": [
                    {"Text": "Temperatures", "Children": [{"Text": "Core (Tctl/Tdie)", "Value": "54,3 °C"}]},
                    {"Text": "Powers", "Children": [{"Text": "Package", "Value": "38,2 W"}]},
                ],
            },
            {
                "Text": "Gigabyte B450M AORUS ELITE",
                "Children": [
                    {
                        "Text": "Fans",
                        "Children": [
                            {"Text": "Fan #1", "Value": "1120 RPM"},
                            {"Text": "Fan #2", "Value": "940 RPM"},
                        ],
                    }
                ],
            },
            {
                "Text": "AMD Radeon RX 6600",
                "Children": [{"Text": "Fans", "Children": [{"Text": "GPU Fan", "Value": "1400 RPM"}]}],
            },
        ],
    }
    res = parse_lhm_tree(tree)
    assert res.connected is True
    assert res.cpu_temp_c == 54.3
    assert res.cpu_power_watts == 38.2
    assert [(f.name, f.rpm) for f in res.chassis_fans] == [("Fan #1", 1120), ("Fan #2", 940)]


def test_watcher_hysteresis_cooldown_and_zero_rpm_logic():
    store = TelemetryStore(":memory:")
    agg = _FakeAggregator()
    cfg = AutonomyConfig(sustained_seconds=10, cooldown_seconds=60, gpu_temp_warn_c=80)
    watcher = AutonomousWatcher(aggregator=agg, store=store, config=cfg)

    # Cool Zero RPM idle must never alert
    assert watcher.evaluate_snapshot(_make_snapshot(gpu_temp=45, gpu_pct=2, gpu_rpm=0), now_mono=0.0) == []

    # Short spike (< 10s) must not alert yet
    hot = _make_snapshot(gpu_temp=85, gpu_pct=90, gpu_rpm=1800)
    assert watcher.evaluate_snapshot(hot, now_mono=10.0) == []
    assert watcher.evaluate_snapshot(hot, now_mono=15.0) == []

    # Sustained >= 10s emits 1 alert, then respects cooldown
    alerts = watcher.evaluate_snapshot(hot, now_mono=21.0)
    assert len(alerts) == 1
    assert alerts[0].code == "GPU_TEMP_HIGH"
    assert watcher.evaluate_snapshot(hot, now_mono=30.0) == []

    # Fan stuck while hot + under heavy load triggers critical alert after sustained window
    stuck = _make_snapshot(gpu_temp=72, gpu_pct=85, gpu_rpm=0)
    assert watcher.evaluate_snapshot(stuck, now_mono=100.0) == []
    stuck_alerts = watcher.evaluate_snapshot(stuck, now_mono=111.0)
    assert any(a.code == "GPU_FAN_STUCK" and a.severity == "critical" for a in stuck_alerts)
    store.close()


def test_daily_schedule_runs_once_per_slot_and_builds_briefings():
    store = TelemetryStore(":memory:")
    agg = _FakeAggregator(_make_snapshot(plan_name="Alto desempenho"))
    watcher = AutonomousWatcher(aggregator=agg, store=store, config=AutonomyConfig())

    morning_dt = datetime.fromisoformat("2026-12-11T08:05:00-04:00")
    watcher.tick(now_dt=morning_dt, mono_ts=100.0)
    watcher.tick(now_dt=morning_dt, mono_ts=120.0)

    events = store.list_alerts()
    routine_events = [e for e in events if e.code == "ROUTINE_MANHA"]
    assert len(routine_events) == 1

    briefing = watcher.build_briefing(slot="noite")
    assert "Alto desempenho" in briefing.speech_summary
    assert any("Equilibrado" in rec for rec in briefing.recommendations)
    store.close()


def test_api_endpoints_end_to_end():
    store = TelemetryStore(":memory:")
    agg = _FakeAggregator(_make_snapshot(cpu_pct=19.5, gpu_temp=44))
    app = create_app(aggregator=agg, store=store, start_background=False, api_key="monitor-secret-key")

    with TestClient(app) as client:
        r_html = client.get("/")
        assert r_html.status_code == 200
        assert "JARVIS" in r_html.text
        token_match = re.search(r'<meta name="monitor-token" content="([^"]+)"', r_html.text)
        assert token_match is not None
        ui_token = token_match.group(1)

        # Sem token/API key deve bloquear 401 e nao expor CORS * nem PNA
        r_unauth = client.get("/api/status", headers={"Origin": "null"})
        assert r_unauth.status_code == 403
        r_missing = client.get("/api/status")
        assert r_missing.status_code == 401
        assert r_missing.headers.get("access-control-allow-origin") is None
        assert r_missing.headers.get("access-control-allow-private-network") is None

        # Origem externa mesmo com token deve falhar com 403
        r_evil_origin = client.get(
            "/api/status",
            headers={"Origin": "https://evil.example", "X-Monitor-Token": ui_token},
        )
        assert r_evil_origin.status_code == 403

        # X-API-Key ou X-Monitor-Token autorizado
        auth_headers = {"X-API-Key": "monitor-secret-key"}
        r_status = client.get("/api/status", headers=auth_headers)
        assert r_status.status_code == 200
        data = r_status.json()
        assert data["cpu"]["utilization_pct"] == 19.5
        assert data["gpu"]["temp_edge_c"] == 44

        r_sim = client.post("/api/jarvis/simulate-check/tarde", headers={"X-Monitor-Token": ui_token})
        assert r_sim.status_code == 200
        assert r_sim.json()["slot"] == "tarde"

        r_events = client.get("/api/events", headers=auth_headers)
        assert r_events.status_code == 200
        assert any(ev["code"] == "SIM_ROUTINE_TARDE" for ev in r_events.json())

        r_cfg = client.post("/api/config/autonomy", json={"auto_power_plan": True}, headers=auth_headers)
        assert r_cfg.status_code == 200
        assert r_cfg.json()["auto_power_plan"] is True

        r_procs = client.get(
            "/api/processes",
            params={"resource": "vram", "sort_by": "vram", "group_by_app": True},
            headers=auth_headers,
        )
        assert r_procs.status_code == 200
        pdata = r_procs.json()
        assert pdata["items"][0]["name"] == "dwm.exe"
        assert pdata["items"][0]["vram_mb"] == 420.5
        chrome_item = next(it for it in pdata["items"] if it["name"] == "chrome.exe")
        assert chrome_item["process_count"] == 2
        assert chrome_item["ram_mb"] == 950.0

        # WebSocket sem token ou com Origin externo rejeita conexao
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect("/ws/telemetry"):
                pass

        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(f"/ws/telemetry?token={ui_token}", headers={"Origin": "https://evil.example"}):
                pass

        with client.websocket_connect(f"/ws/telemetry?token={ui_token}") as ws:
            msg = ws.receive_json()
            assert msg["snapshot"]["cpu"]["utilization_pct"] == 19.5

    store.close()


def test_parse_gpu_memory_and_filter_processes():
    parsed = parse_gpu_memory_counters(
        [
            ("pid_1848_luid_0x00000000_0x0001B3A7_phys_0", 400 * 1024 * 1024),
            ("pid_1848_luid_0x00000000_0x0001B3A7_phys_1", 50 * 1024 * 1024),
            ("pid_14004_luid_0x00000000_0x0001B3A7_phys_0", 128 * 1024 * 1024),
            ("total_zero", 0),
        ]
    )
    assert parsed == {1848: 450.0, 14004: 128.0}

    sample = [
        ProcessInfo(pid=1010, name="chrome.exe", ram_mb=300.0, vram_mb=150.0, cpu_pct=2.0),
        ProcessInfo(pid=1020, name="Chrome.exe", ram_mb=500.0, vram_mb=10.0, cpu_pct=1.0),
        ProcessInfo(pid=1848, name="dwm.exe", ram_mb=0.0, vram_mb=490.0, vram_shared_mb=120.0, cpu_pct=1.5),
        ProcessInfo(pid=1030, name="PhoneExperienceHost.exe", ram_mb=320.0, vram_mb=95.6, cpu_pct=0.2),
        ProcessInfo(pid=1040, name="notepad.exe", ram_mb=40.0, vram_mb=0.0, cpu_pct=0.0),
    ]
    vram_only = filter_and_group_processes(sample, resource="vram", sort_by="vram", group_by_app=True)
    assert [it.name for it in vram_only] == ["dwm.exe", "chrome.exe", "PhoneExperienceHost.exe"]
    assert vram_only[1].process_count == 2 and vram_only[1].ram_mb == 800.0 and vram_only[1].vram_mb == 160.0

    optional_only = filter_and_group_processes(sample, resource="optional", sort_by="ram", group_by_app=True)
    assert [(it.name, it.category, it.can_close) for it in optional_only] == [
        ("PhoneExperienceHost.exe", "optional", True)
    ]

    ram_min = filter_and_group_processes(sample, resource="ram", sort_by="ram", min_mb=400.0, group_by_app=True)
    assert [it.name for it in ram_min] == ["chrome.exe"]

    search_pid = filter_and_group_processes(sample, resource="all", query="1020", group_by_app=False)
    assert [it.pids for it in search_pid] == [[1020]]


def test_close_processes_protects_system_and_closes_optional():
    assert classify_process("dwm.exe", 1848)[2] is False
    assert classify_process("python.exe", 4)[2] is False
    assert classify_process("ollama.exe", 3310)[2] is False
    assert classify_process("docker.exe", 4420)[2] is False
    assert classify_process("VmmemWSL", 5520)[2] is False
    assert classify_process("PhoneExperienceHost.exe", 17020) == (
        "optional",
        "Vincular ao Celular (Windows)",
        True,
    )

    terminated: list[int] = []

    def fake_term(pid: int) -> tuple[bool, str]:
        terminated.append(pid)
        return (True, "Encerrado")

    live = [
        ProcessInfo(pid=1848, name="dwm.exe", ram_mb=0.0, vram_mb=490.0),
        ProcessInfo(pid=3310, name="ollama.exe", ram_mb=512.0, vram_mb=4200.0),
        ProcessInfo(pid=17020, name="PhoneExperienceHost.exe", ram_mb=320.0, vram_mb=95.6),
        ProcessInfo(pid=18910, name="PAD.Console.Host.exe", ram_mb=398.3, vram_mb=4.7),
    ]
    blocked = close_processes_safely([1848, 3310], live, terminator=fake_term)
    assert blocked.closed_pids == []
    assert blocked.skipped and terminated == []

    store = TelemetryStore(":memory:")
    snap = _make_snapshot()
    snap.top_processes = live
    agg = _FakeAggregator(snap)
    app = create_app(
        aggregator=agg,
        store=store,
        start_background=False,
        process_terminator=fake_term,
        api_key="monitor-secret-key",
    )
    auth_headers = {"X-API-Key": "monitor-secret-key"}

    with TestClient(app) as client:
        r_noauth = client.post("/api/processes/close", json={"app_name": "PhoneExperienceHost.exe", "pids": [17020]})
        assert r_noauth.status_code == 401
        assert terminated == []

        r_block = client.post("/api/processes/close", json={"app_name": "ollama.exe", "pids": [3310]}, headers=auth_headers)
        assert r_block.status_code == 400

        r_ok = client.post(
            "/api/processes/close",
            json={"app_name": "PhoneExperienceHost.exe", "pids": [17020]},
            headers=auth_headers,
        )
        assert r_ok.status_code == 200
        res = r_ok.json()
        assert res["closed_pids"] == [17020]
        assert res["freed_ram_mb"] == 320.0
        assert res["freed_vram_mb"] == 95.6
        assert terminated == [17020]

        events = client.get("/api/events", headers=auth_headers).json()
        assert any(ev["code"] == "PROCESS_CLOSED" for ev in events)

    store.close()


def test_storage_prune_old_removes_expired_samples():
    store = TelemetryStore(":memory:")
    old_ts = (datetime.now(timezone.utc).astimezone() - timedelta(days=10)).isoformat(timespec="seconds")
    fresh_ts = datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")
    old_snap = _make_snapshot()
    old_snap.timestamp = old_ts
    fresh_snap = _make_snapshot()
    fresh_snap.timestamp = fresh_ts

    store.save_sample(old_snap)
    store.save_sample(fresh_snap)
    removed = store.prune_old(max_sample_days=7, max_alerts=500)
    assert removed == 1
    stats = store.get_period_stats(hours=24 * 30)
    assert stats.sample_count == 1
    store.close()


def test_resolve_vram_usage_prefers_dedicated_and_caps_fallback():
    # Dedicated VRAM usage matches physical capacity (~26.1% on 8GB RX 6600)
    assert resolve_vram_usage(dedicated_mb=2136, fallback_mb=14241, total_mb=8176) == (2136, 26.1)
    # Legacy fallback above physical total is bounded instead of reporting 172%+
    assert resolve_vram_usage(dedicated_mb=None, fallback_mb=14241, total_mb=8176) == (8176, 100.0)
    assert resolve_vram_usage(dedicated_mb=None, fallback_mb=None, total_mb=8176) == (None, None)


def test_briefing_handles_none_gpu_sensors_and_ui_serves_offline_tailwind():
    snap = _make_snapshot()
    snap.gpu.utilization_pct = None
    snap.gpu.temp_edge_c = None
    snap.gpu.temp_hotspot_c = None
    snap.gpu.fan_rpm = None
    snap.gpu.power_watts = None

    store = TelemetryStore(":memory:")
    agg = _FakeAggregator(snap)
    app = create_app(aggregator=agg, store=store, start_background=False, api_key="monitor-secret-key")
    watcher = AutonomousWatcher(aggregator=agg, store=store)
    briefing = watcher.build_briefing(slot="sob_demanda", current=snap)
    assert "None" not in briefing.speech_summary
    assert "N/D" in briefing.speech_summary

    with TestClient(app) as client:
        html = client.get("/").text
        assert "tailwindcss.min.js" not in html
        assert "/static/tailwind.css" in html
        css_resp = client.get("/static/tailwind.css")
        assert css_resp.status_code == 200
        assert len(css_resp.text) > 1000

        bad_cfg = client.post(
            "/api/config/autonomy",
            json={"gpu_temp_warn_c": 10},
            headers={"X-API-Key": "monitor-secret-key"},
        )
        assert bad_cfg.status_code == 422

    store.close()
