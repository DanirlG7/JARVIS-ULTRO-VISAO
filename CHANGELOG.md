# Changelog

Todas as mudanças relevantes e entregas deste projeto serão documentadas neste arquivo.

## [0.1.2] - 2026-11-30
### Modificado / Ajustado
- Substituição do arquivo resumido `docs/GUIA_MESTRE_V4.md` pela versão integral em texto puro: [`docs/GUIA_MESTRE_V4_COMPLETO.txt`](docs/GUIA_MESTRE_V4_COMPLETO.txt) (1145 linhas com 100% dos templates 11.1 a 11.14, scripts de deploy, backup, autostart, FinOps, riscos e critérios de pronto detalhados).
- Atualização das regras 1 e 4 no `CONTEXTO_PROJETO.md` para apontar obrigatoriamente para `docs/GUIA_MESTRE_V4_COMPLETO.txt`.
- Refinamento do texto da ADR-002 no `docs/DECISOES.md`: backend Vulkan qualificado como "geralmente funciona em Radeon no Windows; validar no Passo 0".

## [0.1.1] - 2026-11-30
### Modificado / Ajustado
- Reforço do `.gitignore` para cobrir `.env.*`, certificados (`*.pfx`, `*.p12`), chaves SSH (`id_rsa*`), credenciais Google OAuth (`credentials*.json`, `token*.json`), `rclone.conf` e dumps de banco (`*.sql.gz`).
- Correção de ponteiro da regra 5 em `CONTEXTO_PROJETO.md` para `## 8. HANDOFF`.
- DDL completo das tabelas `chat_conversations` e `chat_messages` formalizado para o `init.sql` (Sprint 1).
- Adicionada coluna `latency_ms INT` no esquema do `ai_token_ledger` (Sprint 1).
- Inclusão das regras 8 e 9 no `CONTEXTO_PROJETO.md` (cópia literal de templates e padrão FastAPI lifespan).
- Atualização das ADRs: ADR-002 (fallback Vulkan), ADR-004 (notação `<->`) e ADR-005 (alerta de orçamento de US$ 1 na Oracle).

## [0.1.0] - 2026-11-30
### Adicionado
- Estrutura base do projeto fora do OneDrive (`C:\Projetos\jarvis-ultron-system`).
- `.gitignore` restritivo bloqueando `.env`, chaves privadas, certs e pastas de credenciais.
- `.env.example` sanitizado como modelo de variáveis de ambiente.
- `CONTEXTO_PROJETO.md` consolidando a v5 do Guia Mestre e bloco de handover.
- Ponteiros de inicialização para agentes: `GEMINI.md`, `CLAUDE.md` e `AGENTS.md`.
- `docs/DECISOES.md` com os 7 primeiros registros de decisões arquiteturais (ADRs).
- Descrição conceitual da tabela de conversas (`chat_conversations` e `chat_messages`) para implementação no Sprint 1.
