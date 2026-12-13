# 03-local-worker/app/ollama_proxy.py
import os
import time
from typing import Any

import requests
from fastapi import HTTPException
from pydantic import BaseModel, Field, field_validator

from app.governor import resource_governor as gov

ALLOWED_GENERATE_MODELS = frozenset({"qwen2.5-coder:7b"})
ALLOWED_EMBED_MODELS = frozenset({"nomic-embed-text:latest"})
ALLOWED_OLLAMA_MODELS = ALLOWED_GENERATE_MODELS | ALLOWED_EMBED_MODELS

INFERENCE_ALLOWED_STATES = frozenset({"IDLE", "WORK", "ACTIVE"})
INFERENCE_BLOCKED_STATES = frozenset({"GAMING", "ECO"})
ALLOWED_OPTIONS_KEYS = frozenset({"temperature", "top_p", "num_predict", "num_ctx"})


class OllamaGenerateRequest(BaseModel):
    model: str = Field(..., min_length=1, max_length=100)
    prompt: str = Field(..., min_length=1)
    system: str | None = None
    options: dict[str, Any] | None = None

    @field_validator("model", "prompt")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("must not be blank")
        return v


class OllamaGenerateResponse(BaseModel):
    model: str
    response: str
    tokens_in: int
    tokens_out: int
    latency_ms: int
    state: str


class OllamaEmbedRequest(BaseModel):
    model: str = Field(..., min_length=1, max_length=100)
    input: str = Field(..., min_length=1)

    @field_validator("model", "input")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("must not be blank")
        return v


class OllamaEmbedResponse(BaseModel):
    model: str
    embedding: list[float]
    dimensions: int
    latency_ms: int
    state: str


def ensure_inference_state_allowed(current_state: str) -> str:
    """Aceita inferencia em IDLE/WORK/ACTIVE; recusa com 503 em GAMING/ECO/desconhecido."""
    normalized = (current_state or "").strip().upper() or "UNKNOWN"
    if normalized not in INFERENCE_ALLOWED_STATES:
        raise HTTPException(
            status_code=503,
            detail=f"worker unavailable for inference in state {normalized}",
            headers={"Retry-After": "60"},
        )
    return normalized


def _sanitize_options(raw_options: dict[str, Any] | None) -> dict[str, int | float] | None:
    if raw_options is None:
        return None
    sanitized: dict[str, int | float] = {}
    for key, val in raw_options.items():
        if key not in ALLOWED_OPTIONS_KEYS:
            raise HTTPException(status_code=400, detail=f"option '{key}' is not allowed")
        if isinstance(val, bool) or not isinstance(val, (int, float)):
            raise HTTPException(status_code=400, detail=f"option '{key}' must be numeric")
        sanitized[key] = val
    return sanitized


def resolve_keep_alive() -> str:
    """Define TTL da VRAM/RAM do Ollama: curto sob pressao de RAM (20s) ou 60s padrao (ADR-020)."""
    if gov.is_low_ram():
        return os.getenv("OLLAMA_LOW_RAM_KEEP_ALIVE", "20s").strip() or "20s"
    return os.getenv("OLLAMA_KEEP_ALIVE", "60s").strip() or "60s"


def call_ollama_generate(
    req: OllamaGenerateRequest,
    current_state: str,
    ollama_url: str,
    max_input_chars: int,
    max_system_chars: int,
    timeout_seconds: float,
) -> OllamaGenerateResponse:
    state = ensure_inference_state_allowed(current_state)
    model = req.model.strip()
    if model not in ALLOWED_GENERATE_MODELS:
        raise HTTPException(status_code=400, detail=f"model '{model}' is not allowed for generate")

    system_text = req.system if req.system is not None else ""
    if len(system_text) > max_system_chars:
        raise HTTPException(
            status_code=413,
            detail=f"system length exceeds maximum of {max_system_chars} characters",
        )
    if len(req.prompt) + len(system_text) > max_input_chars:
        raise HTTPException(
            status_code=413,
            detail=f"input length exceeds maximum of {max_input_chars} characters",
        )

    options = _sanitize_options(req.options)
    payload: dict[str, Any] = {
        "model": model,
        "prompt": req.prompt,
        "stream": False,
        "keep_alive": resolve_keep_alive(),
    }
    if req.system is not None and req.system.strip():
        payload["system"] = req.system
    if options:
        payload["options"] = options

    started = time.monotonic()
    try:
        resp = requests.post(
            f"{ollama_url.rstrip('/')}/api/generate",
            json=payload,
            timeout=timeout_seconds,
        )
    except requests.Timeout as exc:
        raise HTTPException(status_code=504, detail="ollama request timed out") from exc
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail="ollama upstream error") from exc

    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail="ollama upstream error")

    try:
        data = resp.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="ollama upstream error") from exc

    if not isinstance(data, dict) or "response" not in data:
        raise HTTPException(status_code=502, detail="ollama upstream error")

    latency_ms = int((time.monotonic() - started) * 1000)
    return OllamaGenerateResponse(
        model=model,
        response=str(data.get("response") or ""),
        tokens_in=int(data.get("prompt_eval_count") or 0),
        tokens_out=int(data.get("eval_count") or 0),
        latency_ms=latency_ms,
        state=state,
    )


def call_ollama_embed(
    req: OllamaEmbedRequest,
    current_state: str,
    ollama_url: str,
    max_input_chars: int,
    timeout_seconds: float,
) -> OllamaEmbedResponse:
    state = ensure_inference_state_allowed(current_state)
    model = req.model.strip()
    if model not in ALLOWED_EMBED_MODELS:
        raise HTTPException(status_code=400, detail=f"model '{model}' is not allowed for embed")

    if len(req.input) > max_input_chars:
        raise HTTPException(
            status_code=413,
            detail=f"input length exceeds maximum of {max_input_chars} characters",
        )

    started = time.monotonic()
    try:
        resp = requests.post(
            f"{ollama_url.rstrip('/')}/api/embed",
            json={"model": model, "input": req.input},
            timeout=timeout_seconds,
        )
    except requests.Timeout as exc:
        raise HTTPException(status_code=504, detail="ollama request timed out") from exc
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail="ollama upstream error") from exc

    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail="ollama upstream error")

    try:
        data = resp.json()
    except ValueError as exc:
        raise HTTPException(status_code=502, detail="ollama upstream error") from exc

    vector: list[float] | None = None
    if isinstance(data, dict):
        embeddings = data.get("embeddings")
        if isinstance(embeddings, list) and embeddings and isinstance(embeddings[0], list):
            vector = [float(x) for x in embeddings[0]]
        elif isinstance(data.get("embedding"), list):
            vector = [float(x) for x in data["embedding"]]

    if not vector:
        raise HTTPException(status_code=502, detail="ollama upstream error")

    latency_ms = int((time.monotonic() - started) * 1000)
    return OllamaEmbedResponse(
        model=model,
        embedding=vector,
        dimensions=len(vector),
        latency_ms=latency_ms,
        state=state,
    )
