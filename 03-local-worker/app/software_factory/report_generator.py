# 03-local-worker/app/software_factory/report_generator.py
from datetime import datetime
from pathlib import Path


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
