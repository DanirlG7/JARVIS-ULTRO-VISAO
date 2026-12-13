from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from datetime import datetime, timezone
import os
from pathlib import Path
import secrets
from typing import Callable, Literal
from urllib.parse import urlparse
import uuid

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.collectors.aggregator import TelemetryAggregator
from app.collectors.win32_system import filter_and_group_processes
from app.models import (
    AutonomyConfig,
    CloseProcessesRequest,
    CloseProcessesResponse,
    JarvisBriefing,
    ProcessFilterResponse,
    TelemetrySnapshot,
    WatcherAlert,
)
from app.power_actions import set_power_plan
from app.process_actions import close_processes_safely
from app.storage import TelemetryStore
from app.watcher import AutonomousWatcher

BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
DEFAULT_DB_PATH = BASE_DIR / "data" / "jarvis_telemetry.db"
LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost"})


class PowerPlanRequest(BaseModel):
    """Payload to switch the Windows active power scheme."""

    plan: str


class AutonomyUpdateRequest(BaseModel):
    """Partial update payload for watcher autonomy settings."""

    enabled: bool | None = None
    auto_power_plan: bool | None = None
    gpu_temp_warn_c: int | None = Field(default=None, ge=45, le=105)
    gpu_hotspot_warn_c: int | None = Field(default=None, ge=55, le=115)
    cpu_idle_warn_pct: float | None = Field(default=None, ge=20.0, le=99.0)
    ram_warn_pct: float | None = Field(default=None, ge=50.0, le=99.0)


def _parse_allowed_origins() -> list[str]:
    raw = os.getenv("MONITOR_ALLOWED_ORIGINS", "")
    origins = [item.strip() for item in raw.split(",") if item.strip()]
    if "*" in origins:
        raise ValueError("MONITOR_ALLOWED_ORIGINS nao pode conter wildcard '*'")
    return origins


def _is_origin_allowed(origin: str | None, host_header: str | None, allowed_origins: list[str]) -> bool:
    """Reject cross-site browser origins unless explicitly allowlisted or matching local monitor host."""
    if not origin:
        return True
    if origin.lower() == "null":
        return False
    if origin in allowed_origins:
        return True
    parsed = urlparse(origin)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        return False
    if parsed.hostname.lower() not in LOOPBACK_HOSTS:
        return False
    if host_header:
        host_only = host_header.split(":", 1)[0].lower()
        if host_only in LOOPBACK_HOSTS and ":" in host_header:
            expected_port = host_header.split(":", 1)[1]
            actual_port = str(parsed.port or (443 if parsed.scheme == "https" else 80))
            return expected_port == actual_port
    return parsed.port == 8765


def create_app(
    aggregator: TelemetryAggregator | None = None,
    store: TelemetryStore | None = None,
    config: AutonomyConfig | None = None,
    start_background: bool = True,
    process_terminator: Callable[[int], tuple[bool, str]] | None = None,
    api_key: str | None = None,
) -> FastAPI:
    """Create configured FastAPI application for Jarvis PC Monitor with token & origin enforcement."""
    owned_store = store is None
    owned_agg = aggregator is None
    agg = aggregator or TelemetryAggregator()
    db = store or TelemetryStore(DEFAULT_DB_PATH)
    watcher = AutonomousWatcher(aggregator=agg, store=db, config=config or AutonomyConfig())

    configured_api_key = (
        api_key if api_key is not None else (os.getenv("MONITOR_API_KEY") or os.getenv("WORKER_API_KEY") or "")
    ).strip()
    ui_session_token = secrets.token_urlsafe(32)
    allowed_origins = _parse_allowed_origins()

    def _is_valid_token(provided_api_key: str | None, provided_ui_token: str | None) -> bool:
        if configured_api_key and provided_api_key and secrets.compare_digest(provided_api_key.strip(), configured_api_key):
            return True
        if provided_ui_token and secrets.compare_digest(provided_ui_token.strip(), ui_session_token):
            return True
        return False

    def _require_auth(request: Request) -> None:
        origin = request.headers.get("origin")
        host_header = request.headers.get("host")
        if not _is_origin_allowed(origin, host_header, allowed_origins):
            raise HTTPException(status_code=403, detail="forbidden origin")

        api_hdr = request.headers.get("x-api-key")
        ui_hdr = request.headers.get("x-monitor-token")
        if not _is_valid_token(api_hdr, ui_hdr):
            raise HTTPException(status_code=401, detail="unauthorized")

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if start_background:
            watcher.start()
        try:
            yield
        finally:
            watcher.stop()
            if owned_agg:
                agg.close()
            if owned_store:
                db.close()

    app = FastAPI(
        title="Jarvis PC Monitor",
        description="Telemetria real Windows + AMD ADL2 + Vigia Autonomo para o Jarvis",
        version="0.2.0",
        lifespan=lifespan,
    )
    if allowed_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=allowed_origins,
            allow_credentials=False,
            allow_methods=["GET", "POST", "OPTIONS"],
            allow_headers=["X-API-Key", "X-Monitor-Token", "Content-Type"],
        )

    app.state.watcher = watcher
    app.state.ui_token = ui_session_token

    if STATIC_DIR.exists():
        app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

    @app.get("/", include_in_schema=False)
    def index() -> HTMLResponse:
        html_path = STATIC_DIR / "index.html"
        if not html_path.exists():
            raise HTTPException(status_code=404, detail="UI nao encontrada")
        html = html_path.read_text(encoding="utf-8")
        meta_tag = f'<meta name="monitor-token" content="{ui_session_token}" />'
        if "</head>" in html:
            html = html.replace("</head>", f"  {meta_tag}\n</head>", 1)
        else:
            html = meta_tag + html
        return HTMLResponse(content=html, headers={"Cache-Control": "no-store"})

    api_router = APIRouter(prefix="/api", dependencies=[Depends(_require_auth)])

    @api_router.get("/status", response_model=TelemetrySnapshot)
    def get_status() -> TelemetrySnapshot:
        return watcher.get_latest()

    @api_router.get("/history", response_model=list[TelemetrySnapshot])
    def get_history(minutes: int = 10) -> list[TelemetrySnapshot]:
        return watcher.get_history(minutes=max(1, min(minutes, 60)))

    @api_router.get("/events", response_model=list[WatcherAlert])
    def get_events(limit: int = 40) -> list[WatcherAlert]:
        return db.list_alerts(limit=max(1, min(limit, 200)))

    @api_router.get("/processes", response_model=ProcessFilterResponse)
    def get_processes(
        resource: Literal["all", "ram", "vram", "optional"] = "all",
        sort_by: Literal["ram", "vram", "cpu", "total"] = "ram",
        q: str = "",
        min_mb: float = 0.0,
        group_by_app: bool = True,
        limit: int = 40,
    ) -> ProcessFilterResponse:
        snap = watcher.get_latest()
        filtered = filter_and_group_processes(
            snap.top_processes,
            resource=resource,
            sort_by=sort_by,
            query=q,
            min_mb=max(0.0, min_mb),
            group_by_app=group_by_app,
        )
        optional_all = filter_and_group_processes(snap.top_processes, resource="optional", group_by_app=True)
        items = filtered[: max(1, min(limit, 100))]
        return ProcessFilterResponse(
            total_ram_gb=snap.memory.total_gb,
            used_ram_gb=snap.memory.used_gb,
            vram_total_mb=snap.gpu.vram_total_mb,
            vram_used_mb=snap.gpu.vram_used_mb,
            filtered_ram_mb=round(sum(it.ram_mb for it in items), 1),
            filtered_vram_mb=round(sum(it.vram_mb for it in items), 1),
            filtered_vram_shared_mb=round(sum(it.vram_shared_mb for it in items), 1),
            optional_count=len(optional_all),
            optional_ram_mb=round(sum(it.ram_mb for it in optional_all), 1),
            optional_vram_mb=round(sum(it.vram_mb for it in optional_all), 1),
            items=items,
        )

    @api_router.post("/processes/close", response_model=CloseProcessesResponse)
    def close_processes(payload: CloseProcessesRequest) -> CloseProcessesResponse:
        if not payload.pids and not payload.app_name:
            raise HTTPException(status_code=400, detail="Informe ao menos um PID ou app_name para encerrar.")
        snap = watcher.get_latest()
        result = close_processes_safely(
            target_pids=payload.pids,
            live_processes=snap.top_processes,
            app_name=payload.app_name,
            terminator=process_terminator,
        )
        if not result.closed_pids and result.skipped:
            raise HTTPException(status_code=400, detail=result.message)
        if result.closed_pids:
            db.save_alert(
                WatcherAlert(
                    id=uuid.uuid4().hex[:12],
                    timestamp=datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
                    severity="info",
                    code="PROCESS_CLOSED",
                    title=f"2º plano fechado: {', '.join(result.closed_names)}",
                    message=result.message,
                )
            )
            if start_background:
                watcher.tick()
        return result

    @api_router.post("/events/ack")
    def ack_events() -> dict[str, int]:
        return {"acknowledged": db.acknowledge_all()}

    @api_router.get("/jarvis/briefing", response_model=JarvisBriefing)
    def get_briefing(slot: Literal["sob_demanda", "manha", "tarde", "noite"] = "sob_demanda") -> JarvisBriefing:
        return watcher.build_briefing(slot=slot)

    @api_router.post("/jarvis/simulate-check/{slot}", response_model=JarvisBriefing)
    def simulate_check(slot: Literal["manha", "tarde", "noite"]) -> JarvisBriefing:
        return watcher.simulate_check(slot=slot)

    @api_router.get("/config/autonomy", response_model=AutonomyConfig)
    def get_autonomy() -> AutonomyConfig:
        return watcher.config

    @api_router.post("/config/autonomy", response_model=AutonomyConfig)
    def update_autonomy(payload: AutonomyUpdateRequest) -> AutonomyConfig:
        updates = payload.model_dump(exclude_none=True)
        for key, value in updates.items():
            setattr(watcher.config, key, value)
        return watcher.config

    @api_router.post("/actions/power-plan")
    def change_power_plan(payload: PowerPlanRequest) -> dict[str, object]:
        snap = watcher.get_latest()
        ok, message = set_power_plan(payload.plan, snap.power_plan.available_plans)
        if not ok:
            raise HTTPException(status_code=400, detail=message)
        updated_plan = agg.win32.read_power_plan(force_refresh=True)
        watcher.tick()
        return {"ok": True, "message": message, "active_plan": updated_plan.model_dump()}

    app.include_router(api_router)

    @app.websocket("/ws/telemetry")
    async def telemetry_ws(ws: WebSocket) -> None:
        origin = ws.headers.get("origin")
        host_header = ws.headers.get("host")
        api_hdr = ws.headers.get("x-api-key")
        token_param = ws.query_params.get("token")
        if not _is_origin_allowed(origin, host_header, allowed_origins) or not _is_valid_token(
            api_hdr, token_param
        ):
            await ws.close(code=1008)
            return

        await ws.accept()
        try:
            while True:
                snap = watcher.get_latest()
                events = db.list_alerts(limit=15)
                await ws.send_json(
                    {
                        "snapshot": snap.model_dump(),
                        "events": [e.model_dump() for e in events],
                        "config": watcher.config.model_dump(),
                    }
                )
                await asyncio.sleep(max(1.0, watcher.config.sample_interval_sec))
        except WebSocketDisconnect:
            return

    return app


app = create_app()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8765, reload=False)
