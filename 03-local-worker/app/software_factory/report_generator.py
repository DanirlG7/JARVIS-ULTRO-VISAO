# 03-local-worker/app/software_factory/report_generator.py
import json
from collections.abc import Callable
from datetime import datetime
from pathlib import Path
from typing import Any

import requests

from app.janitor.file_janitor import _check_abort


def write_ultron_report(
    project_dir: Path,
    project_name: str,
    prompt: str,
    delivered: str,
    next_evolution: str,
) -> Path:
    """Gera o relatorio tecnico ULTRON_REPORT.md na pasta do projeto."""
    project_dir.mkdir(parents=True, exist_ok=True)
    report_path = project_dir / "ULTRON_REPORT.md"
    content = f"""# ULTRON TECHNICAL REPORT - {project_name}
**Data de geracao:** {datetime.now().strftime('%d/%m/%Y %H:%M')}

## 1. Solicitacao original
{prompt}

## 2. Arquitetura e artefatos entregues
{delivered}

## 3. Diretrizes de evolucao (Mark II - auditoria U.L.T.R.O.N.)
{next_evolution}
"""
    report_path.write_text(content, encoding="utf-8")
    return report_path


def _generate_with_local_ollama(
    ollama_url: str,
    project_name: str,
    prompt: str,
    model: str = "qwen2.5-coder:7b",
) -> tuple[str, str]:
    sys_prompt = (
        "Voce e U.L.T.R.O.N. (Fabrica de Codigo Mark I -> Mark II). "
        "Responda APENAS JSON valido com as chaves "
        '{"architecture_summary": "...", "future_improvements": "..."}. '
        "Seja tecnico, objetivo e enxuto."
    )
    user_prompt = f"Projeto: {project_name}\nSolicitacao:\n{prompt[:4000]}"
    resp = requests.post(
        f"{ollama_url.rstrip('/')}/api/generate",
        json={
            "model": model,
            "prompt": user_prompt,
            "system": sys_prompt,
            "stream": False,
            "options": {"temperature": 0.2, "num_predict": 600},
        },
        timeout=45,
    )
    if resp.status_code >= 400:
        raise RuntimeError(f"OLLAMA_CODE_FACTORY_HTTP_{resp.status_code}")
    raw = str(resp.json().get("response") or "").strip()
    start = raw.find("{")
    end = raw.rfind("}")
    if start >= 0 and end > start:
        try:
            parsed = json.loads(raw[start : end + 1])
            arch = str(parsed.get("architecture_summary") or "").strip()
            future = str(parsed.get("future_improvements") or "").strip()
            if arch or future:
                return arch, future
        except ValueError:
            pass
    return raw, "Revisar testes automatizados, metricas FinOps e modularizacao Mark II."


def run_code_factory_task(
    *,
    project_dir: Path,
    project_name: str,
    prompt: str,
    delivered: str = "",
    next_evolution: str = "",
    use_ollama: bool = False,
    ollama_url: str = "http://127.0.0.1:11434",
    should_abort: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    _check_abort(should_abort)
    arch_summary = delivered.strip()
    evolution = next_evolution.strip()

    if use_ollama and (not arch_summary or not evolution):
        _check_abort(should_abort)
        try:
            gen_arch, gen_evo = _generate_with_local_ollama(ollama_url, project_name, prompt)
            if not arch_summary:
                arch_summary = gen_arch
            if not evolution:
                evolution = gen_evo
        except (requests.RequestException, ValueError, RuntimeError):
            pass

    if not arch_summary:
        arch_summary = f"Estrutura inicial Mark I gerada para '{project_name}'."
    if not evolution:
        evolution = "Planejar suite de testes, limites de cota FinOps e revisao Mark II."

    _check_abort(should_abort)
    report_path = write_ultron_report(
        project_dir=project_dir,
        project_name=project_name,
        prompt=prompt,
        delivered=arch_summary,
        next_evolution=evolution,
    )
    return {
        "report_path": str(report_path),
        "project_name": project_name,
        "prompt": prompt,
        "architecture_summary": arch_summary,
        "future_improvements": evolution,
    }
