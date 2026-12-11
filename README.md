# Ecossistema J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.

Guia Mestre v5 — Assistente Pessoal Distribuído Multi-IA com Tríade de Personas e Custo R$ 0,00 Extra.

---

## 📌 Visão Geral
Sistema de produtividade e orquestração pessoal distribuído em três camadas:
1. **Núcleo Cloud 24/7:** Oracle Cloud Always Free (ARM, 2 OCPUs, 12 GB RAM) rodando Spring Boot 3, PostgreSQL com pgvector e Caddy com HTTPS automático.
2. **Interface Web / Mobile:** Web HUD PWA construído em React, TypeScript e Tailwind CSS, hospedado na Vercel Hobby.
3. **Nó Operário Local:** PC Windows 11 com AMD Radeon RX 6600 (8 GB VRAM), FastAPI e Ollama nativo para processamento em períodos ociosos.

A comunicação interna é 100% isolada via rede Mesh VPN **Tailscale**.

---

## 🚀 Status do Projeto (v0.11.0 — 06/12/2026)
- [x] **Passo 0 (`0.1`–`0.8`):** Validado com 2 riscos aceitos em `0.3` e `0.6` (`RX 6600 + Ollama 100% GPU`, `.wslconfig`, `Tailscale`, limites reais de APIs e conta Vercel Hobby sem cartão).
- [x] **Sprint 1 (`sprint/1-infra-db`):** Infraestrutura Docker (Oracle + override Plano B1 `docker-compose.pc.yml`), `Caddyfile` e `scripts/init.sql` (`pgvector` + `10` tabelas).
- [x] **Sprint 2 (`sprint/2-cloud-core`):** Núcleo Java `21` / Spring Boot `3.5.6` (`JwtService` `HS256`, `ApiKeyFilter`, `LoginRateLimiter`, hardening `404`, `ResourceQuotaGovernor`, `GeminiClient`, `DualDebateEngine`).
- [x] **Sprint 3 (`sprint/3-local-worker`):** Worker Windows Python `3.13.9` (`03-local-worker/`), Governador Win32, unload GPU `/api/embed`, proxy Ollama autenticado (`200`/`503`/`401`), poller e `setup-local.ps1` (`UltronWorker`).
- [x] **Sprint 4 (`sprint/4-deploy-backup`):** `deploy-oracle.sh` (`--oracle`/`--b1`), `backup.sh` com `rclone` obrigatório + `--verify-restore` validado em banco limpo, e `setup-b1.ps1` (`UltronBackup` + Funnel allowlist).
- [x] **Sprint 5A (`sprint/5-hud-briefing`, backend):** `BriefingJob` (`06:30`), `ClosingJob` (`22:30` `America/Cuiaba`), *catch-up*, índice `idx_daily_events_unique_job` e APIs `/api/briefings`, `/api/inbox`, `/api/overrides`, `/api/conversations` (`ADR-014`).
- [x] **Sprint 5B (`sprint/5-hud-frontend`, `ADR-016`):** `LocalWorkerOllamaClient` *fail-closed* para `sensitive=true` no `01-cloud-core` (`80/80` testes) + frontend `02-web-hud/` (React + TypeScript + Tailwind + PWA em `127.0.0.1` com proxy Vite, temas, chat sensível, Arena de Debate, Cotas/PC e Briefings/Inbox).
- [x] **Sprint 6 — Telegram (`sprint/6-telegram`, dormente/desativado por padrão):** *long polling* restrito por `TELEGRAM_CHAT_ID` (`ADR-015`), mantido inativo no código em favor de **App PC em segundo plano + APK mobile**.
- [x] **Sprint 6 — Módulo J.A.R.V.I.S. Completo (`sprint/6-jarvis-core`, `ADR-017`):** Flyway (`V1` baseline + `V2` + `V3` livre sem TRAEL), `persona_profiles`, `daily_routines`, `backup_history`, memória conversacional multi-turno + `PersonaContextBuilder` blindado, `BriefingService` sem corte de 6 linhas e editor no `02-web-hud/` (`89/89` Java + `5/5` Vitest + Flyway `V1`–`V3` em Postgres `16.16`).
- [ ] **Próximas etapas:** **1) APIs (`OpenAiCompatibleClient`/Groq + Whisper voz, Gmail *read-only*) + autonomia segura no PC (`03-local-worker`) + aprendizado/ações proativas + U.L.T.R.O.N. & V.I.S.Ã.O. (RAG `pgvector`, `CODE_FACTORY`)**; **2) App PC em segundo plano** *(APK Android adiado para depois)*.

---

## 🧭 Para Agentes e Desenvolvedores
Este repositório é operado em cooperação por múltiplos agentes de IA (Antigravity/Gemini, Claude, ChatGPT e Ollama).
* A fonte única de verdade é o arquivo [`CONTEXTO_PROJETO.md`](CONTEXTO_PROJETO.md).
* As decisões arquiteturais estão registradas em [`docs/DECISOES.md`](docs/DECISOES.md).
* O histórico de versões está em [`CHANGELOG.md`](CHANGELOG.md).
* A revisão técnica geral (`Passo 0` a `Sprint 6 Telegram`) para auditoria está em [`docs/REVISAO_GERAL_PROJETO.md`](docs/REVISAO_GERAL_PROJETO.md).
