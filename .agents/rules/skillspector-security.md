---
description: Auditoria automatica via SkillSpector antes de instalar ou integrar skills, plugins, MCPs ou repositorios externos.
---

# Politica de Seguranca para Skills e Repositorios Externos

1. Antes de instalar, clonar ou integrar qualquer *skill* (`SKILL.md`), plugin, servidor MCP ou repositorio externo sugerido no chat, execute o scanner local offline:
   ```powershell
   $env:GIT_CONFIG_COUNT="1"; $env:GIT_CONFIG_KEY_0="http.sslBackend"; $env:GIT_CONFIG_VALUE_0="openssl"
   skillspector scan <url-ou-caminho> --no-llm
   ```
2. O hook de workspace em `.agents/hooks.json` (`hooks/skillspector_gate.py`) audita automaticamente comandos de instalacao (`npx skills add`, `git clone`, `uv tool install`/`pip install` via URL Git, `claude mcp add`).
3. Se o resultado for `CAUTION` ou `DO_NOT_INSTALL`, **nao** prossiga sem apresentar ao usuario a pontuacao de risco (`0-100`) e os achados principais para decisao explicita.
