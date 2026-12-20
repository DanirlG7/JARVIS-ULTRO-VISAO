# 03-local-worker/app/main.py
import logging
import os
import secrets
import threading
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException

load_dotenv()

logger = logging.getLogger("ultron.local_worker")

from app.files_and_shortcuts import (  # noqa: E402
    FileListRequest,
    FileListResponse,
    FileReadRequest,
    FileReadResponse,
    ShortcutRunRequest,
    ShortcutRunResponse,
    list_allowed_directory,
    read_allowed_file,
    run_safe_shortcut,
)
from app.governor import resource_governor as gov  # noqa: E402
from app.ollama_proxy import (  # noqa: E402
    OllamaEmbedRequest,
    OllamaEmbedResponse,
    OllamaGenerateRequest,
    OllamaGenerateResponse,
    call_ollama_embed,
    call_ollama_generate,
)
from app.queue.poller import heartbeat_loop, poller_loop  # noqa: E402

INBOUND_TOKEN_ENV = "WORKER_INBOUND_TOKEN"
MIN_SECRET_LENGTH = 16

PLACEHOLDER_API_KEYS = frozenset(
    {
        "",
        "mesma-chave-do-nucleo",
        "gerar-com-openssl-rand-hex-32",
        "troque-este-token-inbound",
        "changeme",
    }
)


def _get_api_key() -> str:
    return os.getenv("WORKER_API_KEY", "").strip()


def _get_core_url() -> str:
    return os.getenv("CLOUD_CORE_URL", "http://127.0.0.1:8080").strip()


def _get_ollama_url() -> str:
    return os.getenv("OLLAMA_URL", "http://127.0.0.1:11434").strip()


def _get_node_name() -> str:
    return os.getenv("WORKER_NODE_NAME", "pc-cuiaba").strip() or "pc-cuiaba"


def _get_int_env(name: str, default: int) -> int:
    raw = os.getenv(name)
    if not raw:
        return default
    try:
        value = int(raw)
        return value if value > 0 else default
    except ValueError:
        return default


def _get_float_env(name: str, default: float) -> float:
    raw = os.getenv(name)
    if not raw:
        return default
    try:
        value = float(raw)
        return value if value > 0 else default
    except ValueError:
        return default


def _is_invalid_secret(value: str) -> bool:
    return value in PLACEHOLDER_API_KEYS or len(value) < MIN_SECRET_LENGTH


def validate_api_key(api_key: str) -> None:
    """Fail-fast na inicializacao caso WORKER_API_KEY esteja ausente ou placeholder."""
    if _is_invalid_secret(api_key):
        raise RuntimeError(
            "WORKER_API_KEY invalida, ausente ou placeholder; configure uma chave real (>= 16 chars)"
        )


def validate_inbound_token(token: str) -> None:
    """Fail-fast caso WORKER_INBOUND_TOKEN esteja definido, porem placeholder/curto."""
    if _is_invalid_secret(token):
        raise RuntimeError(
            "WORKER_INBOUND_TOKEN invalido ou placeholder; configure um token real (>= 16 chars) "
            "ou deixe vazio para usar WORKER_API_KEY (legado)"
        )


def _get_inbound_token() -> str:
    """Token esperado no header X-API-Key das rotas de entrada (trava 14).

    Usa WORKER_INBOUND_TOKEN (token do nucleo -> worker via Cloudflare Tunnel). Se vazio,
    cai para WORKER_API_KEY por compatibilidade (o aviso e emitido uma unica vez no lifespan).
    """
    return os.getenv(INBOUND_TOKEN_ENV, "").strip() or _get_api_key()


def require_key(key: str | None) -> None:
    expected = _get_inbound_token()
    if _is_invalid_secret(expected) or not key or not secrets.compare_digest(key, expected):
        raise HTTPException(status_code=401, detail="unauthorized")


@asynccontextmanager
async def lifespan(app: FastAPI):
    api_key = _get_api_key()
    validate_api_key(api_key)
    inbound_token = os.getenv(INBOUND_TOKEN_ENV, "").strip()
    if inbound_token:
        validate_inbound_token(inbound_token)
        if secrets.compare_digest(inbound_token, api_key):
            logger.warning(
                "WORKER_INBOUND_TOKEN igual a WORKER_API_KEY; use tokens distintos (trava 14)"
            )
    else:
        logger.warning(
            "WORKER_INBOUND_TOKEN ausente; rotas de entrada aceitam WORKER_API_KEY (modo legado). "
            "Defina um token separado (trava 14)."
        )

    stop_event = threading.Event()
    if os.getenv("WORKER_DISABLE_BACKGROUND_LOOPS", "").strip() != "1":
        core_url = _get_core_url()
        node_name = _get_node_name()
        state_getter = lambda: gov.STATE["current"]

        threading.Thread(
            target=gov.main,
            args=(stop_event,),
            name="governor-loop",
            daemon=True,
        ).start()
        threading.Thread(
            target=heartbeat_loop,
            args=(core_url, api_key, node_name, state_getter, stop_event),
            name="heartbeat-loop",
            daemon=True,
        ).start()
        threading.Thread(
            target=poller_loop,
            args=(core_url, api_key, state_getter, stop_event),
            name="poller-loop",
            daemon=True,
        ).start()
    try:
        yield
    finally:
        stop_event.set()


app = FastAPI(title="ultron-local-worker", lifespan=lifespan)


@app.get("/health")
def health() -> dict[str, object]:
    return {"ok": True, "state": gov.STATE["current"]}


@app.get("/state")
def state(x_api_key: str | None = Header(default=None)) -> dict[str, str]:
    require_key(x_api_key)
    return {"state": gov.STATE["current"]}


@app.post("/ollama/generate", response_model=OllamaGenerateResponse)
def ollama_generate(
    body: OllamaGenerateRequest,
    x_api_key: str | None = Header(default=None),
) -> OllamaGenerateResponse:
    require_key(x_api_key)
    return call_ollama_generate(
        req=body,
        current_state=gov.STATE["current"],
        ollama_url=_get_ollama_url(),
        max_input_chars=_get_int_env("OLLAMA_MAX_INPUT_CHARS", 16000),
        max_system_chars=_get_int_env("OLLAMA_MAX_SYSTEM_CHARS", 8000),
        timeout_seconds=_get_float_env("OLLAMA_GENERATE_TIMEOUT_SECONDS", 60.0),
    )


@app.post("/ollama/embed", response_model=OllamaEmbedResponse)
def ollama_embed(
    body: OllamaEmbedRequest,
    x_api_key: str | None = Header(default=None),
) -> OllamaEmbedResponse:
    require_key(x_api_key)
    return call_ollama_embed(
        req=body,
        current_state=gov.STATE["current"],
        ollama_url=_get_ollama_url(),
        max_input_chars=_get_int_env("OLLAMA_MAX_INPUT_CHARS", 16000),
        timeout_seconds=_get_float_env("OLLAMA_EMBED_TIMEOUT_SECONDS", 15.0),
    )


@app.post("/files/list", response_model=FileListResponse)
def files_list(
    body: FileListRequest,
    x_api_key: str | None = Header(default=None),
) -> FileListResponse:
    require_key(x_api_key)
    return list_allowed_directory(body, gov.STATE["current"])


@app.post("/files/read", response_model=FileReadResponse)
def files_read(
    body: FileReadRequest,
    x_api_key: str | None = Header(default=None),
) -> FileReadResponse:
    require_key(x_api_key)
    return read_allowed_file(
        body,
        gov.STATE["current"],
        default_max_bytes=_get_int_env("WORKER_MAX_READ_BYTES", 32768),
    )


@app.post("/shortcuts/run", response_model=ShortcutRunResponse)
def shortcuts_run(
    body: ShortcutRunRequest,
    x_api_key: str | None = Header(default=None),
) -> ShortcutRunResponse:
    require_key(x_api_key)
    return run_safe_shortcut(body, gov.STATE["current"])
