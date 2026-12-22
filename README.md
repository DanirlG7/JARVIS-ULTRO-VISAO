# Ecossistema J.A.R.V.I.S., U.L.T.R.O.N. & V.I.S.Ã.O.

Guia Mestre v5 — Assistente Pessoal Distribuído Multi-IA com Tríade de Personas e Custo R$ 0,00 Extra.

---

## 📌 Visão Geral
Sistema de produtividade e orquestração pessoal distribuído em três camadas:
1. **Núcleo Cloud 24/7 (`01-cloud-core/`):** Oracle Cloud Always Free (ARM, 2 OCPUs, 12 GB RAM) ou Plano B1 provisório no PC via Docker rodando Spring Boot 3, PostgreSQL com `pgvector`, Flyway e Caddy com HTTPS automático.
2. **Interface Conversacional (`02-web-hud/` — `ADR-024`) & Clientes Nativos (Etapa 3):** frontend local leve em Vite + React 18 + TypeScript + Tailwind CSS (base visual `RuixenMoonChat` em `127.0.0.1:5173`, sem Vercel) consumindo as APIs REST do núcleo, em paralelo ao futuro App PC em segundo plano e App Celular.
3. **Nó Operário Local (`03-local-worker/`):** PC Windows 11 com AMD Radeon RX 6600 (8 GB VRAM), FastAPI, Ollama nativo para processamento em períodos ociosos e ponte/auto-sync bidirecional com Obsidian (`04-knowledge-base/`).

A comunicação interna é 100% isolada via rede Mesh VPN **Tailscale**.

---

## 🚀 Status do Projeto (v0.13.0 — 21/12/2026)
- [x] **Passo 0 (`0.1`–`0.8`):** Validado com 2 riscos aceitos em `0.3` e `0.6` (`RX 6600 + Ollama 100% GPU`, `.wslconfig`, `Tailscale`, limites reais de APIs; hospedagem Vercel cancelada posteriormente na `ADR-022`).
- [x] **Sprint 1 (`sprint/1-infra-db`):** Infraestrutura Docker (Oracle + override Plano B1 `docker-compose.pc.yml`), `Caddyfile` e `scripts/init.sql` (`pgvector` + `10` tabelas).
- [x] **Sprint 2 (`sprint/2-cloud-core`):** Núcleo Java `21` / Spring Boot `3.5.6` (`JwtService` `HS256`, `ApiKeyFilter`, `LoginRateLimiter`, hardening `404`, `ResourceQuotaGovernor`, `GeminiClient`, `DualDebateEngine`).
- [x] **Sprint 3 (`sprint/3-local-worker`):** Worker Windows Python `3.13.9` (`03-local-worker/`), Governador Win32, unload GPU `/api/embed`, proxy Ollama autenticado (`200`/`503`/`401`), poller e `setup-local.ps1` (`UltronWorker`).
- [x] **Sprint 4 (`sprint/4-deploy-backup`):** `deploy-oracle.sh` (`--oracle`/`--b1`), `backup.sh` com `rclone` obrigatório + `--verify-restore` validado em banco limpo, e `setup-b1.ps1` (`UltronBackup` + Funnel allowlist).
- [x] **Sprint 5A (`sprint/5-hud-briefing`, backend):** `BriefingJob` (`06:30`), `ClosingJob` (`22:30` `America/Cuiaba`), *catch-up*, índice `idx_daily_events_unique_job` e APIs `/api/briefings`, `/api/inbox`, `/api/overrides`, `/api/conversations` (`ADR-014`).
- [x] **Sprint 5B (`sprint/5-hud-frontend`, `ADR-016` -> web removida na `ADR-022`):** `LocalWorkerOllamaClient` *fail-closed* para `sensitive=true` mantido no `01-cloud-core`; antigo frontend `02-web-hud/` removido pela `ADR-022`.
- [x] **Sprint 6 — Telegram (`sprint/6-telegram`, dormente/desativado por padrão):** *long polling* restrito por `TELEGRAM_CHAT_ID` (`ADR-015`), mantido inativo no código em favor de **App PC em segundo plano + App Celular**.
- [x] **Sprint 6 — Etapa 1: Módulo J.A.R.V.I.S. Completo (`sprint/6-jarvis-core`, `ADR-017`):** Flyway (`V1` baseline + `V2` + `V3` livre sem TRAEL), `persona_profiles`, `daily_routines`, `backup_history`, memória conversacional multi-turno + `PersonaContextBuilder` blindado e `BriefingService` sem corte de 6 linhas.
- [x] **Sprint 6 — Etapas 2 & 2B (`sprint/6-autonomia-apis` / `ADR-018`, `ADR-019`, `ADR-020`):** `OpenAiCompatibleClient` (Groq + Whisper STT), Gmail *read-only* no Ollama local, autonomia segura (`WORKER_ALLOWED_ROOTS`, `/files/*`, `/shortcuts/run`, `CODE_FACTORY`, `RAG_INDEX`), `Flyway V4`/`V5`, `ControlledToolExecutor`, `UserPreferenceService`, Radar de urgência, tuning de RAM Plano B1, governador adaptativo, `scripts/modo-jogo.ps1` e `jarvis-pc-monitor/`.
- [x] **Sprint 6 — Etapa 2C & Cancelamento da Web (`sprint/6-obsidian-brain`, `ADR-021`, `ADR-022`):** Vault `04-knowledge-base/` bidirecional com `ObsidianBridgeService`, auto-sync silencioso no worker (`ObsidianAutoSyncWatcher`), `scripts/setup-obsidian.ps1`, e **remoção integral de `02-web-hud/` e referências à Vercel (`ADR-022`)**.
- [x] **Sprint 7 — Base do Frontend Conversacional (`sprint/7-frontend`, `ADR-024` + `ADR-025`):** retomada estritamente local do `02-web-hud/` (Vite + React 18 + Tailwind CSS, sem Vercel) com base `RuixenMoonChat`, esfera de partículas 3D por persona (`ParticleSphere`), acesso direto sem usuário/senha no modo local (`HUD_AUTH_ENABLED=false` em `docker-compose.pc.yml`), barra lateral de conversas, painel de PC/cotas e suporte a modo `Local`/RAG/`CONFIRMATION_REQUIRED`.
- [ ] **Próxima etapa — Expansão do Frontend + Etapa 3:** evoluir módulos sobre o `RuixenMoonChat` (Arena, Radar, Briefings, Obsidian) e clientes dedicados (App PC em 2º plano + App Celular).

---

## 🧭 Para Agentes e Desenvolvedores
Este repositório é operado em cooperação por múltiplos agentes de IA (Antigravity/Gemini, Claude, ChatGPT e Ollama).
* A fonte única de verdade é o arquivo [`CONTEXTO_PROJETO.md`](CONTEXTO_PROJETO.md).
* As decisões arquiteturais estão registradas em [`docs/DECISOES.md`](docs/DECISOES.md).
* O histórico de versões está em [`CHANGELOG.md`](CHANGELOG.md).
* A revisão técnica geral (`Passo 0` a `Sprint 6 Telegram`) para auditoria está em [`docs/REVISAO_GERAL_PROJETO.md`](docs/REVISAO_GERAL_PROJETO.md).
