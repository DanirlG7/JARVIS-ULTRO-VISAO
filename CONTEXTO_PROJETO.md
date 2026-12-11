# CONTEXTO_PROJETO.md (Guia Mestre v5)

## 1. Objetivo
Ecossistema de assistente pessoal distribuído composto por três personas (J.A.R.V.I.S., U.L.T.R.O.N. e V.I.S.Ã.O.).
No modo provisório (**Plano B1 / ADR-008**), o núcleo leve roda no próprio PC via Docker (portanto **não é 24/7** enquanto hospedado no PC), mantendo a **Oracle Cloud Always Free (24/7)** como destino final assim que o bloqueio de cadastro for resolvido.
O PC com GPU RX 6600 atua como nó operário nativo em períodos ociosos, e o usuário interage através de um Web HUD / PWA (hospedado na Vercel). O projeto tem como meta R$ 0,00 de custo extra, com travas ativas contra estouro de cotas e consumo desenfreado de APIs.

## 2. Arquitetura (Resumo)
- **01-cloud-core:** Java 21 + Spring Boot 3 + Postgres 16 (pgvector).
  - *Modo Provisório (Plano B1 / ADR-008 e ADR-009):* Roda no próprio PC via Docker usando arquivo de override **`docker-compose.pc.yml`** (`127.0.0.1:8080:8080`, `mem_limit: 1g`, `.wslconfig` 4 GB, `host.docker.internal:8000` para falar com o worker), exposto via **Tailscale Funnel** (`*.ts.net`, porta pública `443`). Backup externo via `rclone` obrigatório.
  - *Destino Final:* Oracle Cloud Always Free (ARM, 2 OCPUs, 12 GB RAM) com `docker-compose.cloud.yml` + Caddy (HTTPS) + DuckDNS.
- **02-web-hud:** React + TypeScript + Tailwind CSS (Vite, PWA). Na Sprint 5B (`ADR-016`), opera estritamente em `127.0.0.1` (`localhost`) via proxy Vite (`/api` -> `127.0.0.1:8080`); acesso futuro no B1 via Tailscale Serve privado e Vercel na Oracle. Trata estado `"núcleo offline"`.
- **03-local-worker:** Python `3.13.9` (`ADR-016`) nativo no Windows 11. No B1, fala com o núcleo via `CLOUD_CORE_URL=http://127.0.0.1:8080` (com `X-API-Key`). FastAPI (porta `8000`) com firewall restrito a Tailscale (`100.64.0.0/10`) + interface WSL/loopback (origem `container -> worker` validada em loopback `127.0.0.1`). Ollama nativo estritamente em **`127.0.0.1:11434`** (nunca `0.0.0.0`) com RX 6600 (8 GB).
- **Rede Privada:** Mesh VPN via Tailscale (`100.64.0.0/10`) interligando PC, nuvem futura e celular (IPs mantidos apenas em `.env`, nunca no Git; notação: `nucleo <-> worker`).
- **Exposição Pública:** Tailscale Funnel no modo B1 (plano gratuito Personal, portas públicas `443`/`8443`/`10000` -> `127.0.0.1:8080`, exige atributo `funnel` na policy/ACL, sujeito a limite de banda não configurável e não publicado); DuckDNS + Caddy na Oracle.

## 3. Divisão do Esquadrão Multi-IA
- **Antigravity (Gemini):** Agente principal executor local e automação contínua. Cria pastas, arquivos, roda testes locais, gerencia Git e executa as sprints operacionais.
- **Claude:** Arquiteto sênior e auditor de segurança. Foco em arquitetura Spring Boot 3, segurança (JWT/ApiKey), pgvector e revisão de contratos.
- **ChatGPT / Codex:** Engenharia de código, suítes de testes unitários, edge cases, refatoração e auditoria de qualidade (QA).
- **Grok (xAI) / Groq:** Processamento ultrarrápido na nuvem para diálogos diários, triagem rápida e auditoria de raciocínio.
- **Ollama local (RX 6600):** Operário local gratuito em background para tarefas silenciosas (modelo padrão `qwen2.5-coder:7b` e embeddings via `nomic-embed-text`).

## 4. REGRAS PARA IAs
1. **Leia este arquivo e o documento `docs/GUIA_MESTRE_V4_COMPLETO.txt` antes de agir.** Todos os templates originais (11.1 a 11.14), scripts, tabelas e critérios de pronto detalhados estão disponíveis em texto puro em `docs/GUIA_MESTRE_V4_COMPLETO.txt`. Execute no máximo UMA sprint por sessão.
2. **Nenhuma IA lê, imprime, cria ou commita `.env` com valores reais, chaves privadas (`*.key`, `*.pem`, `*.pfx`, `id_rsa*`), credenciais (`credentials*.json`, `token*.json`), IPs privados reais ou nomes de conta.** *(Opção A — formalizada em 02/12/2026)* IAs executam comandos de infraestrutura apenas com `--env-file .env.example` (ou `--no-interpolate`). Comandos que carregam o `.env` real (`docker compose up`, testes de chave, `config` sem `--env-file`) são executados **somente pelo usuário**, que reporta apenas o resultado (código HTTP, `len`, sucesso/falha), nunca o conteúdo. Se algum teste futuro exigir mudança nessa fronteira, abrir ADR própria em vez de afrouxar a Regra 2.
3. **Não altere pastas ou códigos de outras sprints sem necessidade expressa e registrada em `docs/DECISOES.md`.**
4. **Trabalhe em branches de sprint (`sprint/X`) e execute todas as validações do critério de pronto (definidos em `docs/GUIA_MESTRE_V4_COMPLETO.txt`) antes de encerrar.**
5. **Ao terminar a sessão:** atualize obrigatoriamente o bloco `## 8. HANDOFF` abaixo com o hash real do último commit anterior e faça um novo `git commit` seguindo exclusivamente o padrão **Conventional Commits** (`tipo(escopo): resumo`, ex.: `docs(adr): ...`, `feat(sprint1): ...`). **Nunca use `git commit --amend` em commit já enviado ao remoto.**
6. **Em dúvida sobre preços, limites de API ou suporte de hardware, NÃO assuma nada:** registre como pendência no HANDOFF.
7. **Nenhum Docker, init.sql ou código de aplicação deve ser criado antes da conclusão do Passo 0 e autorização do usuário.**
8. **Templates de código do guia:** Copie os templates literalmente, com variáveis limpas (`${DB_USER}`, `$SSH`), sem barras invertidas extras. A `\` no fim de linha dos scripts `.sh` e `.ps1` é continuação de linha, não escape.
9. **Padrão do Worker FastAPI:** No worker Python, declare `app = FastAPI(title="ultron-local-worker", lifespan=lifespan)` logo após a definição da função `lifespan`.

## 5. Status das Sprints
- [x] **Passo 0 (FECHADO COM 2 RISCOS ACEITOS PELO USUÁRIO — não "validado" em `0.3`/`0.6`):**
  - [x] `0.1` Pasta `C:\JARVIS-ULTRO-VISAO`, Git e repositório privado remoto no GitHub.
  - [x] `0.2` Ollama nativo (RX 6600): **validado!** Modelo padrão `qwen2.5-coder:7b` (4.8 GB, **`100% GPU`**) e `nomic-embed-text:latest` (335 MB, **`100% GPU`**, 768 dimensões) confirmados via `ollama ps`, com unload < 2s *(achado Sprint 3: `nomic-embed-text` exige `/api/embed` com `input` não vazio + `keep_alive: 0` ou `ollama stop`)*. Modelo `qwen3:8b` já existente foi apenas exploratório; modelo padrão permanece `qwen2.5-coder:7b` (ADR-009).
  - [x] `0.3` Núcleo (Go/No-Go — **fechado com risco aceito pelo usuário, não "validado" em jogo**): Oracle Brasil exigindo CNPJ -> adotado **Plano B1 provisório** (ADR-008/009: Docker no PC com `docker-compose.pc.yml`). `C:\Users\danie\.wslconfig` (4 GB RAM, 4 núcleos, 2 GB swap) criado; `VirtualizationFirmwareEnabled = True`, **WSL2 (`3.0.5.0`, kernel `6.18.58.1-1`, `Ubuntu` v2)** e **Docker Desktop (`v4.101.0`, Docker `29.10.1`)** operando sob `.wslconfig` (`MemTotal = 4108902400` bytes). **Momento 3 (jogo + anti-cheat) não executado** (Momento 2 deu `0.90 GB` livres sem jogo). **Gatilho de reversão:** travada ou aviso de anti-cheat na primeira sessão de jogo com Docker ligado (mitigação: desligar Docker ao jogar; eventual `autoMemoryReclaim` via nova ADR). Oracle mantida como destino final.
  - [x] `0.4` Tailscale: **concluído!** Instalado no PC e no celular; `tailscale ping` PC <-> celular validado (212 ms). MagicDNS, HTTPS Certificates (ACME) e atributo `funnel` ativados; teste real em **4G** (com Wi-Fi e app Tailscale desligados no celular) abriu `<h1>ola</h1>` via servidor isolado em `127.0.0.1:8080` (`200 OK`) e foi encerrado imediatamente com `tailscale funnel reset` (`No serve config`, pasta temporária removida). *(Achado real de segurança mantido na ADR-009: CT logs atraem bots em segundos com socket local `127.0.0.1`).*
  - [x] `0.5` Domínio público: dispensado no B1 (coberto por `*.ts.net` do Tailscale Funnel; DuckDNS retorna na migração Oracle).
  - [x] `0.6` Chaves de API gratuitas (Google AI Studio e Groq — **fechado com risco aceito pelo usuário**): **limites reais verificados em `01/12/2026`** (Seção `6.1`; reconferir mensalmente). `.env` local ativo e ignorado (`.gitignore:2:.env`), `GROK len=0`, `Gemini HTTP 200` e `Groq HTTP 200`, Google sem faturamento, `git log --all` limpo. Chaves mantidas por decisão do usuário (*User Override*): **rotacionar antes de qualquer faturamento e confirmar nos painéis que as chaves antigas sumiram**. *(Regra 2 Opção A formalizada em `02/12/2026`).*
  - [x] `0.7` Travas de custo: **fechado para proteção de custo em `01/12/2026`** (`vercel.com`): plano **Hobby ativo**, **sem método de pagamento/cartão cadastrado**, AI Gateway Credit `$0.00` (`Auto-reload Off`) e *Spend Management* indisponível no Hobby (risco de cobrança = R$ 0,00). **Risco separado de disponibilidade (Sprint 5):** conferido no painel em `01/12/2026` que **não há banner de `paused`/`suspended` no time**; o alerta `"Exceeded free resources"` refere-se a **1 Blob Store público** (`2,680 / 2K` Blob Advanced Operations, `"Limits Exceeded"`, retomada em `28/12/2026`). Recomendado apagar o Blob Store se não estiver mais em uso e reconfirmar antes da Sprint 5 que a conta segue sem pausa/restrição (`vercel.com/docs/functions/usage-and-pricing/legacy-pricing`).
  - [x] `0.8` Contexto mestre (`CONTEXTO_PROJETO.md`), ADRs (`docs/DECISOES.md`), guia integral (`docs/GUIA_MESTRE_V4_COMPLETO.txt`) e ponteiros na raiz.
- [x] **Sprint 1:** Infraestrutura concluída, auditada pelo Claude e integrada na `main` em `02/12/2026` (`sprint/1-infra-db`): árvore de pastas (`.gitkeep`), ponteiros, `.gitignore`, `.env.example` (com alerta de escape `$` para bcrypt), `.wslconfig.template`, `docker-compose.cloud.yml` literal (template 11.2), `docker-compose.pc.yml` (`caddy` em `profiles: ["so-oracle"]`, `cloud-core` em `127.0.0.1:8080:8080`, `extra_hosts`, `LOCAL_WORKER_URL`), `Caddyfile` e `scripts/init.sql` (template 11.4 + ADR-007 + ADR-011 + `latency_ms`, `google:gemini-embedding-001` `DISABLED`; validado com `--env-file .env.example` em volume limpo e removido com `down -v`). **Nota de ciclo de vida do banco:** o `init.sql` roda só no primeiro start em volume vazio; mudanças de schema exigem migração ou recriar o volume (`down -v`).
- [x] **Sprint 2:** Núcleo Spring Boot concluído e integrado na `main` em `03/12/2026` (`sprint/2-cloud-core`): Spring Boot `3.5.6` / Java `21` (`ADR-012`), `JwtService` `HS256` + `ApiKeyFilter` fail-fast + `LoginRateLimiter` por usuário/global + hardening `404` uniforme UTF-8 sem `/actuator` nem *stack trace*, `ResourceQuotaGovernor` com `UPDATE` SQL atômico + `daily_token_limit = NULL` + `sensitive=true` estritamente local, `prompts/*.md`, `PersonaRouter`, `GeminiClient` (`11/11` IDs confirmados via `GET /v1beta/models`, retry curto e mapeamento `502`/`503`/`504` com falha no ledger), `DualDebateEngine` (3 chamadas individuais no RPD/RPM/circuit breaker/`ai_token_ledger`), endpoints `/api/ask`, `/api/debate` e `/api/internal/*`, **`53/53` testes passando** e runtime validado no Postgres 16 real.
- [x] **Sprint 3:** Worker Windows nativo (Governador com unload de embedding via ADR-010, Win32 API, Poller em `127.0.0.1:8080`, endpoint Ollama autenticado aceitando `200` em `IDLE`/`WORK`/`ACTIVE` e retornando `503` em `GAMING`/`ECO`, com *allowlist* de modelos, limite de entrada/timeout, contrato prévio em `docs/CONTRATO_WORKER_OLLAMA.md` e testes `401`/`503`/`200` + `30/30` `pytest`; medição real `container -> worker` via loopback `127.0.0.1` e tarefa `UltronWorker` validada com `Start-ScheduledTask` -> `Running` e `/health` = `ACTIVE`; verificação natural pós-reboot completo do Windows diferida para o próximo reinício pelo usuário)
- [x] **Sprint 4:** Automação de deploy ([scripts/deploy-oracle.sh](scripts/deploy-oracle.sh) `--oracle`/`--b1`), backup atômico com `rclone` obrigatório e `--verify-restore` ([scripts/backup.sh](scripts/backup.sh) validado ao vivo com `ultron_2026-12-06.sql.gz` `4085` bytes -> Google Drive e restore real em banco limpo com `vector 0.8.7`, `10` tabelas e `18` linhas em `ai_providers_pool`), e setup B1 ([scripts/setup-b1.ps1](scripts/setup-b1.ps1) com `UltronBackup` `03:00` e allowlist Tailscale Funnel bloqueando `/api/internal/*`). **Pendências aceitas:** teste externo 4G no Funnel adiado pelo usuário em `06/12/2026` para priorizar uso local (Funnel resetado com `AllowFunnel=False`); deploy real na Oracle mantido pronto aguardando desbloqueio de conta (`0.3`).
- [x] **Sprint 5A (backend):** `BriefingJob` (`06:30`) / `ClosingJob` (`22:30` `America/Cuiaba`), *catch-up*, índice único parcial `idx_daily_events_unique_job` ([scripts/init.sql](scripts/init.sql)), APIs `/api/briefings`, `/api/inbox`, `/api/overrides`, `/api/conversations` e `nodes`/`serverTimeCuiaba` em `/api/quotas` (**`62/62` testes passando** + **validação ao vivo em PostgreSQL `16.16` real** com `ddl-auto: validate`, `401`, idempotência 2x, `user_overrides` e reinício sem duplicação; integrada na `main` em `06/12/2026`).
- [x] **Sprint 5B (`sprint/5-hud-frontend` — `ADR-016`):** implementados primeiro o `LocalWorkerOllamaClient` no `01-cloud-core` (*fail-closed* para `sensitive=true` via `${LOCAL_WORKER_URL}/ollama/{generate,embed}` com `X-API-Key` e *allowlist*, integrado ao `AiExecutionService` — **`80/80` testes Java passando**) e o frontend `02-web-hud/` (React + TypeScript + Tailwind + Vite + PWA em `127.0.0.1` com proxy `/api` removendo `Origin`: Login JWT em `sessionStorage` + estado `"núcleo offline"`, Chat com troca de temas `JARVIS`/`ULTRON`/`VISAO` + toggle `"Dado sensível"`, Arena de Debate + botão `Ignorar` -> `user_overrides`, Painel de Cotas/PC `ADR-011` e Briefings/Inbox com `CATCH-UP` + `ACK` — **`tsc -b && vite build` PWA + `4/4` testes Vitest + smoke proxy Vite OK**, validado ao vivo em `10/12/2026`).
- [ ] **Sprint 6+ (em execução por etapas — prioridade reajustada pelo usuário em `10/12/2026`):**
  - [x] **Telegram (`ADR-015`, código mantido dormente/desativado por padrão):** implementado na `main`, porém **dispensado como canal principal** em `06/12/2026` em favor de **App PC em segundo plano**.
  - [x] **Etapa (1) — J.A.R.V.I.S. Livre + Flyway `V1`–`V3` (`sprint/6-jarvis-core` / `ADR-017`, integrada na `main` em `10/12/2026`):** Flyway (`V1` = `init.sql` congelado + `V2` com `persona_profiles`, `daily_routines` e `backup_history` + `V3` removendo `TRAEL` e tornando o J.A.R.V.I.S. agente livre/proativo focado em urgências), cérebro modular (`PersonaContextBuilder` + `ContextContributor` SPI + filtro `SAFE_METADATA`/`SENSITIVE_LOCAL_ONLY`), memória conversacional em `/api/ask`, `BriefingService` completo, APIs `/api/personas`, `/api/routines`, `/api/backups`, `/api/internal/backups` e editor no `02-web-hud` (`89/89` Java + `5/5` Vitest + `V1+V2+V3` validados ao vivo em Postgres `16.16` real + `ultron-core`/`UltronWorker`/`127.0.0.1:5173`).
  - [x] **Etapa (2) — APIs, Autonomia no PC e Evolução das 3 Personas (`sprint/6-autonomia-apis` / `ADR-018`, concluída em `10/12/2026`):** `OpenAiCompatibleClient` (`groq:*` + `whisper-large-v3-turbo` STT via `POST /api/audio/transcribe` com `sensitive=true` *fail-closed* `503`), **Gmail API *read-only*** (`GmailClient`/`GmailTriageService` triando estritamente no `LocalWorkerOllamaClient` / `gmail_triage_log`), autonomia segura no `03-local-worker` (`WORKER_ALLOWED_ROOTS`, `POST /files/{list,read}`, `POST /shortcuts/run`, `CODE_FACTORY`, `RAG_INDEX`, `POST /api/internal/tasks/{id}/requeue` em `GAMING`/`ECO`), `Flyway V4`, `ControlledToolExecutor` (até 3 ações/turno com isolamento de arquivos locais), `UserPreferenceService` (`user_preferences` + reforço por override/chat), `UrgencyRadarService` (`GET /api/radar` + `UrgencyRadarJob`), `FinOpsLedgerContextContributor` + Arena com contexto operacional (`ai_token_ledger` + `project_reports`) e **V.I.S.Ã.O.** (`MemoryCompressorService` + `KnowledgeRagService` `pgvector` HNSW). Validado com `108/108` Java, `33/33` pytest e `7/7` Vitest; pendente validação ao vivo em PostgreSQL `16` real (`V4` + `ddl-auto: validate`) e smoke B1.
  - [ ] **Etapa (3) — Cliente Desktop (App PC em 2º plano) + Celular futuro:** aplicativo desktop Windows em segundo plano (*tray*/notificações/voz/atalho). **APK Android / celular adiado** por decisão explícita do usuário em `10/12/2026` para depois da estabilização do PC e das personas.

## 6. Modelo de Dados e Esquema de Tabelas
*(Consolidado em [scripts/init.sql](scripts/init.sql) na Sprint 1 — 10 tabelas e extensão `vector 0.8.7` — e versionado a partir da Sprint 6 via **Flyway**: `V1__baseline_init.sql` congelado com `baselineOnMigrate=true` + `V2` + `V3` + `V4__autonomia_preferencias_rag.sql`).*

- `ai_providers_pool`: **uma linha por modelo** (ADR-011), `provider_name VARCHAR(80)`, tiers (`LOCAL`, `FREE_POOL`, `PAID`), cotas reais (`daily_token_limit` nullable onde `NULL` significa **"não informado"**, nunca ilimitado nos `FREE_POOL`, `daily_request_limit`, `rpm_limit`, `tpm_limit`) e status (`ACTIVE`, `COOLDOWN`, `DISABLED`), incluindo `groq:whisper-large-v3-turbo` (`V4`).
- `ai_token_ledger`: Contabilidade de tokens (`tokens_in` e `tokens_out` com `DEFAULT 0`), **`latency_ms INT`** e auditoria de falhas (**`attempt_count`**, **`http_status`**, **`rate_limited_429_count`** pela ADR-011).
- `user_overrides`: Registro de divergências onde o usuário ignorou conselhos do Jarvis ou Ultron.
- `local_task_queue`: Fila de tarefas para o worker Windows (CODE_FACTORY, FILE_JANITOR, RAG_INDEX), enriquecida com `result_json JSONB` (`V4`).
- `node_heartbeat`: Telemetria de nós ativos e estados (GAMING, WORK, IDLE, ECO).
- `daily_events_inbox`: Mensagens, eventos e faturas capturadas para briefing matinal/triagem Gmail/ferramentas do chat.
- `project_reports`: Relatórios técnicos gerados pela fábrica de código (`CODE_FACTORY` `DONE` / Mark I -> Mark II).
- `knowledge_embeddings`: Vetores de dimensão 768 (`nomic-embed-text`) com índice HNSW, ampliada na `V4` com `chunk_index`, `content_hash`, `created_at` e índice único `(file_path, chunk_index)`.
- `persona_profiles` (`V2` / `ADR-017`): Perfis editáveis da tríade (`jarvis`, `ultron`, `visao`) com prompt, temperatura, `max_output_tokens`, complexidade/`sensitive_by_default`, estilo/tom e ficha `user_context`.
- `daily_routines` (`V2` / `ADR-017`): Agenda fixa recorrente (`DAILY`/`WEEKLY`/`MONTHLY`/`ONCE`) em `America/Cuiaba` integrada ao `BriefingService` e ao contexto do chat.
- `backup_history` (`V2` / `ADR-017`): Registro de execuções de backup (`backup.sh` -> `/api/internal/backups`) para consulta no Briefing e HUD.
- `user_preferences` (`V4` / `ADR-018`): Preferências manuais, aprendidas, inferidas e derivadas de *overrides* (`pref_key`, `category`, `pref_value`, `source`, `confidence`, `reinforcement_count`, `sensitive`, `active`).
- `gmail_triage_log` (`V4` / `ADR-018`): Deduplicação de e-mails triados no Ollama local sem armazenar corpo nem remetente na tabela de auditoria.
- **Tabelas de Conversas (Sprint 1 + `V4`):** `chat_conversations` (`V1`, ampliada na `V4` com `compressed_summary`, `compressed_up_to_message_id`, `contains_sensitive`) e `chat_messages` (`V1`):
  ```sql
  CREATE TABLE chat_conversations (
    id BIGSERIAL PRIMARY KEY,
    title VARCHAR(200),
    persona VARCHAR(20) NOT NULL CHECK (persona IN ('JARVIS','ULTRON','VISAO')),
    created_at TIMESTAMP NOT NULL DEFAULT now()
  );

  CREATE TABLE chat_messages (
    id BIGSERIAL PRIMARY KEY,
    conversation_id BIGINT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    role VARCHAR(10) NOT NULL CHECK (role IN ('user','assistant')),
    persona VARCHAR(20),
    content TEXT NOT NULL,
    tokens_in INT,
    tokens_out INT,
    created_at TIMESTAMP NOT NULL DEFAULT now()
  );

  CREATE INDEX idx_chat_messages_conv ON chat_messages (conversation_id, created_at);
  ```

## 6.1 Limites de APIs (verificado em 01/12/2026)
*(Fonte: painéis reais das contas em `01/12/2026`. Reconferir mensalmente conforme Regra 6 e ADR-011).*
- **Google AI Studio (`aistudio.google.com/rate-limit`, Free Tier):**
  - *Alta cota diária (Flash Lite):* `Gemini 3.5 Flash Lite` e `Gemini 3.1 Flash Lite` = **15 RPM / 250K TPM / 500 RPD**.
  - *Flash padrão (cota diária restrita):* `Gemini 4 Hydrogen`, `Gemini 3.8 Flash`, `Gemini 3.6 Flash`, `Gemini 3 Flash` e `Gemini 2.5 Flash` = **5 RPM / 250K TPM / 20 RPD** (`Gemini 2.5 Flash Lite` = **10 RPM / 250K TPM / 20 RPD**).
  - *Gemma abertos:* `Gemma 4 26B` e `Gemma 4 31B` = **30 RPM / 16K TPM / 14.4K RPD**.
  - *Embeddings:* `Gemini Embedding 1` = **100 RPM / 30K TPM / 1K RPD**; `Gemini Embedding 2` = **100 RPM / 30K TPM** *(RPD não exibido na captura)*.
  - *Modelos zerados no Free Tier (`0/0/0`):* `Gemini 4 Neon`, `Gemini 4 Carbon`, `Gemini 4 Argon`, `Gemini 3.1 Pro`, `Gemini 2.5 Pro`, `Gemini 2 Flash`, `Gemini 2 Flash Lite`, `Deep Research Pro Preview`, `Computer Use Preview`.
- **Groq (`console.groq.com/settings/limits`, Free Plan):**
  - *Chat Completions principais:* `qwen/qwen3.8-27b`, `openai/gpt-oss-120b` e `openai/gpt-oss-20b` = **30 RPM / 1K RPD / 8K TPM / 200K TPD**; `allam-2-7b` = **30 RPM / 7K RPD / 6K TPM / 500K TPD**; `openai/gpt-oss-safeguard-20b` = **3 RPM / 1K RPD / 2K TPM / 200K TPD**; `meta-llama/llama-prompt-guard-2-22m` e `86m` = **30 RPM / 14.4K RPD / 15K TPM / 500K TPD**.
  - *Audio / TTS:* `whisper-large-v3` e `whisper-large-v3-turbo` = **20 RPM / 2K RPD / 7.2K s/h / 28.8K s/dia**; `canopylabs/orpheus-v1-english` e `orpheus-arabic-saudi` = **10 RPM / 100 RPD / 1.2K TPM / 3.6K TPD**.
- **Notas para Sprints 1–2 (ver ADR-011):**
  - Modelos mais fortes (`Neon`, `Carbon`, `Argon`) têm cota `0` no Free Tier, confirmando o trabalho pesado via `manual handoff`.
  - A cota semanal do Antigravity (app/IDE) é separada das chaves de API de runtime do projeto.
  - Substituir os *placeholders* do `init.sql` e adicionar colunas por requisição/minuto conforme **ADR-011**.

## 7. Decisões Arquiteturais
Consulte o histórico formal de decisões em [docs/DECISOES.md](docs/DECISOES.md):
- ADR-001: Governador de Hardware nativo no Windows (Win32 API).
- ADR-002: Ollama nativo no Windows (RX 6600); fallback principal em `llama-server` com Vulkan (validado desnecessário no Passo 0.2: Ollama atingiu `100% GPU`).
- ADR-003: Fila de Tarefas no modelo PULL (polling pelo worker).
- ADR-004: Topologia de Rede Híbrida (Tailscale privado + Caddy HTTPS público, notação `<->`).
- ADR-005: Conta Oracle Cloud Always Free sob plano PAYG com alerta de orçamento em US$ 1.
- ADR-006: Protocolo de Governança Multi-IA (Single Source of Truth no Git).
- ADR-007: Adiantamento do SQL da tabela de conversas para o Sprint 1 (`init.sql`).
- ADR-008: Núcleo provisório no PC Local (Plano B1 mantendo `docker-compose.cloud.yml` literal + override `docker-compose.pc.yml` com `caddy.profiles: ["so-oracle"]`, `127.0.0.1:8080`, Tailscale Funnel gratuito portas `443`/`8443`/`10000` com limite de banda não publicado e atributo `funnel` na policy, `.wslconfig` 4 GB, `rclone` obrigatório), mantendo Oracle como destino final.
- ADR-009: Comunicação interna B1 (`CLOUD_CORE_URL=http://127.0.0.1:8080`, medição `container -> worker` na Sprint 3 antes de fixar firewall/loopback, Ollama estritamente em `127.0.0.1:11434`), hardening Sprint 2 (sem `/actuator`, sem *stack trace*, `404` uniforme, rate limit usuário + global em memória) e modelo local padrão `qwen2.5-coder:7b`.
- ADR-010: Desvios controlados dos templates 11.8 e 11.9 (Sprint 3): unload de embedding via `/api/embed` (ou `ollama stop`) e endpoint autenticado (`X-API-Key`) no worker para proxy do Ollama aceitando `200` em `IDLE`/`WORK`/`ACTIVE`, retornando `503` em `GAMING`/`ECO`, com *allowlist* de modelos, limite de entrada/timeout, contrato prévio e testes `401`/`503`/`200`.
- ADR-011: Cotas por requisição (`uma linha por modelo` em `ai_providers_pool`, `provider_name VARCHAR(80)`, `daily_token_limit` `NULL` = *"não informado"* nunca ilimitado nos `FREE_POOL`, colunas `daily_request_limit`, `requests_used_today`, `rpm_limit`, `tpm_limit`), contagem de **tentativas e `429`** no `ai_token_ledger` (`tokens_in`/`tokens_out` `DEFAULT 0`), roteamento `ResourceQuotaGovernor` pelo limite mais restritivo, `Flash Lite` padrão e **dados sensíveis estritamente no Ollama local** (nunca `FREE_POOL`).
- ADR-012: Stack Java `21` / **Spring Boot `3.5.6`**, Maven Wrapper, Spring Security stateless (`ApiKeyFilter` fail-fast com digest SHA-256 + `JwtFilter`), **JJWT `0.12.6`** fixado em `HS256` (`>= 256 bits`) e **H2 (`test`)** apenas para suíte rápida (não substitui `ddl-auto: validate`, `vector(768)` e `JSONB` no Postgres real).
- ADR-013: Desvios controlados da Sprint 4 (`scripts/deploy-oracle.sh` com preflight Oracle/B1 e `--b1`, `scripts/backup.sh` com escrita atômica, `rclone` obrigatório e `--verify-restore`, `scripts/setup-b1.ps1` com allowlist Tailscale Funnel bloqueando `/api/internal/*` e tarefa `UltronBackup`) — *Aprovado* (teste externo 4G adiado pelo usuário em 06/12/2026).
- ADR-014: Escopo reduzido da Sprint 5 (`Sprint 5A` backend jobs `06:30`/`22:30` `America/Cuiaba` + *catch-up* + APIs REST usando tabelas existentes + índice único parcial `idx_daily_events_unique_job` em `scripts/init.sql`, sanitização de `category` e `POST /api/briefings/run` idempotente por padrão) e adiamento da `Sprint 5B` (`02-web-hud` PWA/App) para etapa futura, mantendo `02-web-hud/.gitkeep` e `docker-compose.pc.yml` em `127.0.0.1:8080` — *Aprovado pelo usuário em 06/12/2026*.
- ADR-015: Integração Telegram na Sprint 6 via *long polling* (`getUpdates`) + `sendMessage` HTTPS autenticado por `TELEGRAM_CHAT_ID` numérico em tempo constante, alertas proativos de briefing/*burn rate*, sanitização de tokens e variáveis opcionais em `docker-compose.cloud.yml` / `.env.example` — *Aprovado em 06/12/2026*.
- ADR-016: Escopo da Sprint 5B (`02-web-hud` estritamente em `localhost` + proxy Vite removendo `Origin`, com futuro Tailscale Serve privado e Vercel/Oracle), ponte `LocalWorkerOllamaClient` *fail-closed* para `sensitive=true` (`ADR-011` ponto 5) e oficialização do Python `3.13.9` no `03-local-worker` — *Aprovado em 06/12/2026*.
- ADR-017: Flyway (`V1` baseline congelado de `init.sql` + `baselineOnMigrate=true` + `V2`), tabelas `persona_profiles`/`daily_routines`/`backup_history`, cérebro modular blindado (`ContextContributor` SPI + memória real + `AiCallOptions`), Briefing enriquecido sem corte de 6 linhas e hook não bloqueante em `scripts/backup.sh` — *Aprovado em 06/12/2026*.
- ADR-018: APIs Groq LLM/`whisper-large-v3-turbo` STT + Gmail *read-only* em triagem estrita no Ollama local (`ADR-011`), autonomia *fail-closed* no `03-local-worker` (`WORKER_ALLOWED_ROOTS`, `/files/{list,read}`, `/shortcuts/run`, `CODE_FACTORY`, `RAG_INDEX`, `/api/internal/tasks/{id}/requeue`), schema `V4`, *tool calling* controlado, `user_preferences`, Radar automático de urgência, FinOps real em U.L.T.R.O.N./Arena e compressor de memória + RAG `pgvector` em V.I.S.Ã.O. (APK/celular mantido adiado para Etapa 3).

## 8. HANDOFF (Atualizado a cada sessão)
- **Data / IA:** 11/12/2026 - Antigravity (revisão e correções pós-Etapa 2 na branch `sprint/6-autonomia-apis`) -> próximo: **Etapa (2) — Validação ao vivo de `Flyway V4`, `?::vector` e fluxo B1 no Docker/Postgres 16 real, depois merge na `main`.**
- **Sprint atual:** `Sprint 6 — Etapa (2) APIs, Autonomia Segura no PC e Tríade Proativa` **CORRIGIDA E VERIFICADA NAS SUÍTES LOCAIS `[x]`** (branch `sprint/6-autonomia-apis`; aguardando validação live em Docker/Postgres 16 no B1).
- **Concluido nesta sessao (sobre `6d41674`):**
  - Auditoria arquitetural e caça a bugs sobre `6d41674` + correção completa dos achados #1 a #9:
  - **Backend (`01-cloud-core`):** liberado `"PATCH"` em `SecurityConfig.corsConfigurationSource` (`/api/preferences/{id}/active`); `ControlledToolExecutor.handleSavePreference` passa a herdar `sensitiveAllowed` e registrar telemetria Ollama de `handleReadAllowedFile` no `ai_token_ledger`; `PersonaContextBuilder` detalha payload de `enqueue_worker_task` e amplia `stripControlTags`; `AiExecutionService` persiste resumo das `actionsExecuted` em `chat_messages`; `MemoryCompressorService` registra consumo local no `ai_token_ledger`; `KnowledgeRagService` remove contagem dupla de falhas e limpa chunks órfãos (`chunk_index >= chunks.size()` / arquivo vazio) ao reindexar.
  - **Worker Python (`03-local-worker`):** `poller.py` passa a aceitar `target_dir` além de `project_dir` em `CODE_FACTORY` (com `prompt` *fallback*) e marca `FAILED` se `/requeue` falhar (`>= 400`); `files_and_shortcuts.py` lê arquivos em `open("rb")` respeitando `limit + 1` bytes, trunca PDF por bytes UTF-8 e trata `ValueError -> 400` em `run_safe_shortcut`; `rag_indexer.py` resolve caminhos relativos à raiz `04-knowledge-base`.
  - **HUD (`02-web-hud/`):** alinhado `AudioTranscriptionResult` (`provider`/`model`) e `runGmailTriage` (`maxResults`/`query`) em `client.ts`; `QuotasPage.tsx` envia `project_dir`, `project_name` e `prompt` para `CODE_FACTORY`; `HomeChatPage.tsx` liga `Dado sensível` automaticamente ao marcar `RAG Knowledge Base` ou abrir conversa `containsSensitive=true` e exibe alerta *burn rate* de STT; `JarvisProfilePage.tsx` trata erros ao alternar/excluir preferências.
  - **Validação local observada após todas as correções:** `01-cloud-core`: `.\mvnw.cmd -o clean package` com **`110/110` testes Java passando**; `03-local-worker`: **`33/33` testes pytest passando**; `02-web-hud`: `tsc -b && vite build` PWA + **`7/7` testes Vitest passando**.
- **Achados e pontos de atencao (Regra 6):**
  - **Validação Postgres/Docker real pendente no B1:** Docker Desktop estava desligado nesta revisão e `application-test.yml` usa H2 (`spring.flyway.enabled: false`); validar `V4__autonomia_preferencias_rag.sql`, `ddl-auto: validate` e `?::vector` em `pgvector/pgvector:pg16` na próxima etapa.
  - **Risco estrutural conhecido:** `<tool_call>` executa ações não destrutivas da allowlist automaticamente após resposta do modelo (sem clique prévio de confirmação no chat), e chamadas `groq:` sem `GROQ_API_KEY` configurada permanecem sujeitas a erro `503` caso o roteador atinja o tier Groq.
  - **APK Android / Celular:** mantido **adiado para Etapa (3)** após estabilização do PC desktop.
- **Proximo passo exato:**
  1. Subir Docker Desktop e executar `docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml up -d --build` (com usuário carregando `.env` real — Regra 2) para validar `Flyway V4`, `?::vector` do RAG e smoke test no HUD (`127.0.0.1:5173`) + `UltronWorker`.
  2. Testar ao vivo no HUD: Radar, microfone Whisper (`sensitive=false`), ferramentas controladas, `CODE_FACTORY` pela aba Cotas & PC, preferências (`PATCH`), e V.I.S.Ã.O. com compressor/RAG.
  3. Concluído o smoke live no B1, fazer `git merge --no-ff sprint/6-autonomia-apis` na `main`, `git push` e iniciar a **Etapa (3)** (App PC em 2º plano).
- **Comandos para validar:**
  - `git status -sb; git log --oneline -n 5`
  - `Push-Location 01-cloud-core; .\mvnw.cmd -o clean package; Pop-Location`
  - `Push-Location 03-local-worker; .\.venv\Scripts\python.exe -m pytest -v; Pop-Location`
  - `Push-Location 02-web-hud; npm run build; npm test; Pop-Location`
- **Problemas e bloqueios:**
  - Cadastro Oracle Cloud segue bloqueado por CNPJ (Plano B1 ativo); `git push` e leitura/edição do `.env` real permanecem com o usuário pela Regra 2 / sandbox TLS.
- **Ultimo commit:** `6d41674` (commit anterior na `sprint/6-autonomia-apis` antes das correções desta sessão)
