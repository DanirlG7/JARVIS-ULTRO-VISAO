# Revisão Técnica Geral do Projeto (Passo 0 → Sprint 6 Telegram)

- **Data da revisão:** 06/12/2026
- **Autor:** Antigravity (Gemini) — Auditoria consolidada solicitada pelo usuário para revisão externa do **Claude (Arquiteto Sênior)**
- **Commit-base auditado:** `90b1be5` (branch `main`, versão [CHANGELOG.md](../CHANGELOG.md) `v0.9.0`)
- **Referências normativas:** [CONTEXTO_PROJETO.md](../CONTEXTO_PROJETO.md), [DECISOES.md](DECISOES.md) (`ADR-001` a `ADR-015`), [CONTRATO_WORKER_OLLAMA.md](CONTRATO_WORKER_OLLAMA.md) e [GUIA_MESTRE_V4_COMPLETO.txt](GUIA_MESTRE_V4_COMPLETO.txt)

---

## 1. Resumo Executivo e Status por Etapa

| Etapa | Branch | Status | Resumo do Entregue |
| --- | --- | --- | --- |
| **Passo 0** (`0.1`–`0.8`) | `main` | `[x]` Fechado (2 riscos aceitos) | Repositório privado, RX 6600 (`qwen2.5-coder:7b` e `nomic-embed-text:latest` `100% GPU`), `.wslconfig`, Tailscale validado, mapa real de cotas (`Seção 6.1`), Hobby Vercel sem cartão (`0.7`). Riscos aceitos: `0.3` sem teste em jogo/anti-cheat e `0.6` com rotação pendente antes de faturamento. |
| **Sprint 1** | `sprint/1-infra-db` (`25e8029`) | `[x]` Concluída | Árvore do monorepo, `.gitignore`, `.env.example`, `.wslconfig.template`, `docker-compose.cloud.yml` (`Caddyfile`), override B1 `docker-compose.pc.yml` (`127.0.0.1:8080`, `caddy` sob perfil `so-oracle`), `scripts/init.sql` (`10` tabelas, extensão `vector 0.8.7`, `18` seeds). |
| **Sprint 2** | `sprint/2-cloud-core` (`83f2e9c`) | `[x]` Concluída | `01-cloud-core/` em Java `21` / Spring Boot `3.5.6` (`ADR-012`), `JwtService` (`HS256`), `ApiKeyFilter` (`/api/internal/**`), `LoginRateLimiter`, hardening `404` UTF-8 sem `/actuator`, `ResourceQuotaGovernor` (`ADR-011`), `GeminiClient`, `DualDebateEngine`, `prompts/*.md` e APIs `/api/auth/*`, `/api/health`, `/api/ask`, `/api/debate`, `/api/quotas`, `/api/internal/*`. |
| **Sprint 3** | `sprint/3-local-worker` (`4ebd3fb`) | `[x]` Concluída | `03-local-worker/` nativo Windows (`Python 3.13.9` na `.venv`), [CONTRATO_WORKER_OLLAMA.md](CONTRATO_WORKER_OLLAMA.md), Win32 Governor + unload `/api/embed` (`ADR-010`), proxy Ollama autenticado (`200` em `IDLE`/`WORK`/`ACTIVE`; `503` em `GAMING`/`ECO`), allowlist estrita, poller `PULL`, `file_janitor.py`, `report_generator.py` e `scripts/setup-local.ps1` (`UltronWorker`). |
| **Sprint 4** | `sprint/4-deploy-backup` (`d58d990`) | `[x]` Concluída | `scripts/deploy-oracle.sh` (`--oracle` / `--b1`), `scripts/backup.sh` atômico com `rclone` obrigatório e `--verify-restore` testado em banco limpo (`10` tabelas, `18` linhas), e `scripts/setup-b1.ps1` (`UltronBackup` `03:00` + Tailscale Funnel bloqueando `/` e `/api/internal/*`, `ADR-013`). Teste externo 4G adiado pelo usuário. |
| **Sprint 5A** | `sprint/5-hud-briefing` (`3e5137e`) | `[x]` Concluída | Backend de agendamentos (`BriefingJob` `06:30`, `ClosingJob` `22:30` `America/Cuiaba`, `BriefingCatchUpRunner`), índice único parcial `idx_daily_events_unique_job` em `scripts/init.sql`, `/api/briefings*`, `/api/inbox*`, `/api/overrides*`, `/api/conversations*`, enriquecimento de `/api/quotas` (`nodes`, `serverTimeCuiaba`) e sanitização contra *prompt injection* (`ADR-014`). |
| **Sprint 5B** | — | `[ ]` Pendente (próxima prioridade) | `02-web-hud/` (atualmente apenas `.gitkeep`): interface React + TypeScript + Tailwind + PWA/APK mobile, tema das personas e decisão de exposição LAN vs Tailscale. |
| **Sprint 6 (Telegram)** | `sprint/6-telegram` (`d101cd6`) | `[x]` Código pronto (desativado por padrão) | `01-cloud-core/.../integrations/telegram/`: *long polling* (`getUpdates`) restrito ao `TELEGRAM_CHAT_ID` numérico em tempo constante (`MessageDigest.isEqual`), `sendMessage` HTTPS em chunks `<= 4000`, alertas de briefing e *burn rate* (`>= 80%` 1x/provedor/dia), `SchedulerConfig` (`poolSize=3`) e endpoints JWT `ADMIN` `/api/integrations/telegram/{status,test}` (`ADR-015`). |
| **Sprint 6 (Restante)** | — | `[ ]` Pausada após Frontend | Configuração/teste ao vivo do Telegram + Gmail API *read-only* (Ollama local), Alexa HTTPS, RAG (`04-knowledge-base/` -> `knowledge_embeddings`) e Fábrica de Código (`CODE_FACTORY`). |

---

## 2. Inventário Técnico Auditado

### 2.1 Superfície HTTP e Autenticação

- **`01-cloud-core` (porta interna `8080`, publicada em `127.0.0.1:8080` no `docker-compose.pc.yml`):**
  - `@Order(1)` (`/api/internal/**`): autenticado exclusivamente por `X-API-Key` (`ApiKeyFilter`, `MessageDigest.isEqual` sobre SHA-256, *fail-fast* com mínimo `32` chars não placeholder). Rotas: `POST /api/internal/heartbeat`, `GET /api/internal/tasks/next` (claim atômico `PENDING -> RUNNING`), `POST /api/internal/tasks/{id}/done`.
  - `@Order(2)` (demais rotas): stateless JWT `HS256` (`JJWT 0.12.6`, `JwtService` com segredo `>= 256` bits, rejeição explícita de `alg=none`), CORS sem wildcard `*`, cabeçalhos `X-Content-Type-Options` e `X-Frame-Options: DENY`, sem `spring-boot-starter-actuator` e com `HardenedErrorController` + `UniformErrorHandler` retornando `404` uniforme JSON UTF-8 sem *stack trace*.
  - Rotas públicas no núcleo: `GET /api/health`, `POST /api/auth/login` (protegida por `LoginRateLimiter` por usuário + global sem confiar em `X-Forwarded-For`), `/error`.
  - Rotas protegidas por `ROLE_ADMIN`: `GET /api/auth/me`, `POST /api/ask`, `POST /api/debate`, `GET /api/quotas`, `GET/POST /api/briefings`, `POST /api/briefings/run`, `POST /api/briefings/{id}/ack`, `GET/POST /api/inbox`, `POST /api/inbox/{id}/ack`, `GET/POST /api/overrides`, `POST /api/overrides/{id}/failed`, `GET /api/conversations`, `GET /api/conversations/{id}/messages`, `GET /api/integrations/telegram/status`, `POST /api/integrations/telegram/test`.
- **`03-local-worker` (nativo Windows, `127.0.0.1:8000`):**
  - Público: `GET /health` (`{"ok": true, "state": "..."}`).
  - Protegido por `X-API-Key` (`secrets.compare_digest` + *fail-fast* no `lifespan`, antes de qualquer leitura de estado): `GET /state`, `POST /ollama/generate`, `POST /ollama/embed`.
  - Allowlist estrita de modelos (`qwen2.5-coder:7b` em `/ollama/generate`; `nomic-embed-text:latest` em `/ollama/embed`), limite de entrada (`OLLAMA_MAX_INPUT_CHARS=16000`, `OLLAMA_MAX_SYSTEM_CHARS=8000`), timeouts explícitos (`60s` / `15s`) e política `503` *fail-closed* com `Retry-After: 60` para `GAMING`, `ECO` ou estado desconhecido.

### 2.2 Banco de Dados e Governança FinOps (`scripts/init.sql`)

- **10 tabelas em `pgvector/pgvector:pg16` (`vector 0.8.7`):** `ai_providers_pool` (`18` modelos seeded: `2` `LOCAL`, `15` `FREE_POOL` Google/Groq, `1` `PAID` `DISABLED`), `ai_token_ledger` (tokens, latência, tentativas e `429`), `user_overrides`, `local_task_queue`, `node_heartbeat`, `daily_events_inbox` (com índice único parcial `idx_daily_events_unique_job`), `project_reports`, `knowledge_embeddings` (`vector(768)` HNSW), `chat_conversations`, `chat_messages`.
- **`ResourceQuotaGovernor`:** *circuit breaker* em memória (`30` chamadas / `10` min), validação prévia de `tpm_limit` e `rpm_limit`, reset diário atômico condicionado a `reset_at` UTC, tratamento de `daily_token_limit = NULL` em `FREE_POOL` como *"não informado"* (exigindo `daily_request_limit`), alerta de *burn rate* aos `80%`, `UPDATE` SQL atômico para contadores e `COOLDOWN` automático em `429`, além de bloqueio estrito de `sensitive=true` contra `FREE_POOL`/`PAID`.

---

## 3. Verificações Reproduzíveis Executadas nesta Revisão (`06/12/2026`, `main` `90b1be5`)

| Verificação | Comando / Alvo | Resultado Observado |
| --- | --- | --- |
| **Suíte Java (`01-cloud-core`)** | `Push-Location 01-cloud-core; .\mvnw.cmd -o clean package; Pop-Location` | **`74/74` testes passando** (`0` falhas, `0` erros, `0` pulados, `36.387 s`, perfil H2 `test`, `69` classes principais e `19` de teste). |
| **Suíte Python (`03-local-worker`)** | `.\.venv\Scripts\python.exe -m pytest -v` | **`30/30` testes passando** (`1.39 s`, `1` *warning* Starlette/httpx, `Python 3.13.9`). |
| **Docker Compose B1 & Oracle** | `docker compose ... --env-file .env.example config --services` | B1: `postgres`, `cloud-core` (`caddy` omitido); Oracle: `postgres`, `cloud-core`, `caddy`. |
| **Scripts Bash (`syntax` + `dry-run`)** | `bash -n scripts/deploy-oracle.sh scripts/backup.sh`, `./scripts/deploy-oracle.sh --b1 --dry-run --env-file .env.example`, `./scripts/backup.sh --dry-run --local-only --env-file .env.example`, `./scripts/deploy-oracle.sh --oracle --dry-run --env-file .env.example` | Sintaxe `bash -n` OK; `--b1 --dry-run` e `backup.sh --dry-run` passaram; `--oracle --dry-run` recusou placeholder `TAILSCALE_ORACLE_IP=100.x.x.x` como esperado. |
| **Scripts PowerShell (AST)** | `Parser::ParseFile` em `scripts/setup-local.ps1` e `scripts/setup-b1.ps1` | `parse_errors=0` em ambos. |
| **Higiene de Segredos no Git (`Regra 2`)** | `git ls-files` e `git log --all --stat` para `.env`, chaves, tokens e dumps | Zero `.env` reais, chaves (`*.key`/`*.pem`/`*.pfx`/`*.p12`), `credentials*.json`, `token*.json`, `rclone.conf` ou `backups/*.sql.gz` na árvore ou no histórico `git log --all`. |
| **Runtime Local Atual (Plano B1)** | `docker ps`, `Get-ScheduledTask`, `/api/health`, `/health` | `ultron-db` `Up 2 days (healthy)` (interno `5432`); `ultron-core` `Up 3 hours` (`127.0.0.1:8080->8080/tcp`, `/api/health` = `{"ok":true}`); `UltronBackup` `Ready` (`06/12/2026 12:09:39`, `LastResult=0`); `UltronWorker` `Ready` (`04/12/2026 13:25:41`, `LastResult=3221225786`, porta `8000` offline sem novo logon desde `02/12/2026`). |

---

## 4. Achados Técnicos, Riscos e Pontos para Parecer do Claude

### [CRÍTICO — Operação Local] Rotação pendente de segredos locais e senha placeholder de banco
1. **Exposição em histórico de chat (`Regra 2` / `HANDOFF` Sprint 6):** conforme registrado em [CONTEXTO_PROJETO.md](../CONTEXTO_PROJETO.md#L134), valores reais locais de `JWT_SECRET`, `WORKER_API_KEY` e `HUD_ADMIN_PASSWORD_HASH` apareceram em um atendimento anterior (além de token OAuth do `rclone` na Sprint 4 e chaves antigas mencionadas no Passo `0.6`). Nada entrou no Git, mas a **rotação local** (`.env`, `03-local-worker/.env` e `rclone config reconnect backup:`) continua obrigatória antes de expor o núcleo na rede ou concluir integrações.
2. **`DB_PASSWORD` no `.env` local:** na Sprint 5A, `./scripts/deploy-oracle.sh --b1` bloqueou execução por `DB_PASSWORD` ainda usar placeholder no `.env` local. Requer atualização coordenada no Postgres (`ALTER USER`) e `.env`.

### [ALTA — Lacuna Funcional para `sensitive=true` e Sprint 6] `AiExecutionService` só despacha prefixo `google:`
- Em [AiExecutionService.java](../01-cloud-core/src/main/java/com/danirlg7/core/orchestrator/AiExecutionService.java#L244-L269), `ResourceQuotaGovernor` roteia corretamente pedidos `sensitive=true`, `complexity=LOW` ou fallback de cota `>= 80%` para `ollama-qwen-7b` (`LOCAL`), e o pool também possui linhas `groq:*` (`FREE_POOL`). Contudo, `executeSingleCall` fixa `SPRINT2_NON_SENSITIVE_PROVIDERS = Set.of("google:")` e lança `NoEligibleProviderException ("Provedor ainda nao habilitado na Sprint 2: ...")` para qualquer outro provedor.
- **Impacto:** o proxy `/ollama/generate` e `/ollama/embed` do worker Python (`Sprint 3`) está pronto, mas o cliente HTTP no `01-cloud-core` (`${LOCAL_WORKER_URL}` com `X-API-Key`) e o cliente `Groq` ainda não existem no Java — pré-requisito obrigatório antes da **Sprint 6 (Gmail *read-only* via Ollama local pela `ADR-011` e RAG `pgvector`)**.

### [MÉDIA — Segurança de Borda / Migração Oracle / Sprint 5B]
1. **Allowlist do Funnel no B1 ([scripts/setup-b1.ps1](../scripts/setup-b1.ps1#L21-L27)):** atualmente publica apenas `/api/health`, `/api/auth`, `/api/ask`, `/api/debate` e `/api/quotas`. Quando o acesso externo via Funnel for reativado na **Sprint 5B**, será necessário decidir a inclusão de `/api/briefings`, `/api/inbox`, `/api/overrides`, `/api/conversations` (mantendo `/api/internal/*` e `/` bloqueados) e testar se há redirects `301` nas rotas sem barra final (`ADR-013`).
2. **Borda Oracle no [Caddyfile](../Caddyfile):** o template 11.2 encaminha todo tráfego de `{$DOMAIN}` para `cloud-core:8080`. Hoje `/api/internal/**` é protegido pelo `ApiKeyFilter`, mas antes de abrir a porta `443` da Oracle na internet convém registrar ADR adicionando bloqueio explícito `404` em `/api/internal*` no próprio `Caddyfile` (já que a comunicação `worker <-> núcleo` na Oracle ocorre pela rede privada Tailscale, `ADR-004`/`ADR-009`).
3. **Evolução incremental do schema sem ferramenta de migração:** `scripts/init.sql` executa apenas em volume `pg_data` vazio (`Sprint 1`), e `ddl-auto: validate` não verifica índices parciais como `idx_daily_events_unique_job` (`Sprint 5A`). Novos upgrades em bancos já criados exigem script SQL manual idempotente ou adoção de Flyway/Liquibase antes de novas alterações.

### [BAIXA — Hardening Operacional, Cobertura e Documentação]
1. **Escopo de diretórios no `FILE_JANITOR`/`CODE_FACTORY` ([poller.py](../03-local-worker/app/queue/poller.py#L15-L38)):** `_is_forbidden_worker_path` bloqueia raízes de drive e pastas do sistema (`Windows`, `Program Files`, `ProgramData`), mas ainda aceita subpastas de usuário como `C:\Users` caso uma tarefa seja inserida manualmente no banco. Recomenda-se *allowlist* explícita de diretórios autorizados (`WORKER_ALLOWED_ROOTS`) ao ativar `CODE_FACTORY` na Sprint 6.
2. **Requeue após `GAMING`/`ECO` (`poller.py`):** tarefas abortadas durante execução por entrada em modo `GAMING`/`ECO` viram `FAILED` hoje em vez de retornar para `PENDING`.
3. **Limitação H2 nos testes Java:** os `74` testes automatizados validam JPA e Security em `H2 (MODE=PostgreSQL)`, que não cobre `vector(768)`, `JSONB` nem índice parcial `WHERE` (mitigado pelos testes ao vivo em PostgreSQL `16.16` nas Sprints 2, 4 e 5A).
4. **Autostart pós-reboot de `UltronWorker`:** validado em execução manual (`Start-ScheduledTask`), com confirmação natural após 1 reinício completo do Windows ainda pendente pelo usuário.
5. **Documentação raiz:** [README.md](../README.md) estava congelado antes da Sprint 1 e foi atualizado junto com este relatório.

---

## 5. Perguntas Recomendadas para Auditoria do Claude

1. Para a **Sprint 5B (`02-web-hud`)**: aprova manter exposição exclusivamente local/LAN (`APK Capacitor` ou dev/preview local via nova ADR ajustando `127.0.0.1:8080`) vs reativar `Tailscale Serve` privado / `Tailscale Funnel` para PWA na Vercel?
2. Para a ponte **`01-cloud-core -> 03-local-worker`** (`sensitive=true`, Gmail *read-only* e RAG `pgvector`): aprova implementar um `LocalWorkerOllamaClient` (`${LOCAL_WORKER_URL}/ollama/generate` e `/ollama/embed` com `X-API-Key`) acoplado ao `AiExecutionService` antes das integrações Gmail/RAG da Sprint 6?
3. Para **migração de schema**: prefere introduzir **Flyway** na Sprint 6 (RAG/Fábrica) ou manter SQL idempotente versionado em `scripts/migrations/` para preservar `init.sql` limpo no Docker?
4. Para a **Oracle (`Caddyfile`)**: confirma necessidade de nova ADR antes do deploy Oracle para responder `404` em `/api/internal*` na borda do Caddy?

---

## 6. Parecer da Auditoria Externa (Claude — 06/12/2026)

*Registrado pelo Antigravity após retorno oficial do Arquiteto Sênior (Claude) sobre a revisão pré-5B (`base: main 90b1be5 + docs/REVISAO_GERAL_PROJETO.md em 4af2626`; código-fonte não lido diretamente pelo Claude nessa rodada).*

### 6.1 Decisões e Diretrizes Aprovadas
1. **Sprint `5B` (`02-web-hud`) — Exposição escalonada:** rodar em `localhost` + proxy Vite na fase de desenvolvimento; liberar celular no Plano B1 posteriormente via **Tailscale Serve privado** (`HTTPS *.ts.net`, sem abrir internet nem LAN); manter **Tailscale Funnel + Vercel** para a etapa Oracle.
2. **Ponte `01-cloud-core -> 03-local-worker` (`LocalWorkerOllamaClient`):** aprovada a implementação com modo *fail-closed* para `sensitive=true`, **de preferência antes da Sprint `5B`** (para habilitar com segurança o toggle `"sensível"` no HUD; no Telegram manter `sensitive=false` por trafegar em servidor terceiro).
3. **Migração de Schema (`Flyway`):** adotar **Flyway** na **1ª mudança de schema** (congelando `scripts/init.sql` como `V1` e usando `baselineOnMigrate=true` para bancos já existentes, como o `ultron-db` do B1).
4. **Borda Oracle (`Caddyfile` + Override Tailscale):** antes de abrir a Oracle na internet, formalizar nova ADR ajustando o `Caddyfile` para allowlist bloqueando `/api/internal*` na borda pública **e** criar override Oracle publicando a porta `8080` do `cloud-core` estritamente no `${TAILSCALE_ORACLE_IP}` (pois `docker-compose.cloud.yml` usa apenas `expose: ["8080"]`, e sem esse bind privado o worker perderia acesso ao núcleo).

### 6.2 Achados Extras e Portão Pré-5B Verificado (`06/12/2026 17:42`)
- **Achados adicionados pelo Claude:**
  - **Backup externo sem criptografia (`backup sem crypt`):** hoje `scripts/backup.sh` envia `ultron_AAAA-MM-DD.sql.gz` comprimido sem cifra para o Google Drive (`rclone`); recomenda-se `rclone crypt` (ou cifra antes do upload) + revogação/reconexão do token OAuth `rclone`.
  - **Versão Python no Worker:** formalizar em ADR futura que `03-local-worker/.venv` opera com **Python `3.13.9`** (em vez de `3.12` citado inicialmente).
  - **Rotação de segredos locais:** mantida como bloqueio crítico pré-exposição (`JWT_SECRET`, `WORKER_API_KEY`, `HUD_ADMIN_PASSWORD_HASH`, `DB_PASSWORD` e `rclone`).
- **Portão pré-5B executado localmente (`06/12/2026 17:42`):**
  - `git status -sb`: `## main...origin/main` (limpo em `4af2626`).
  - `netstat -ano | findstr ":5432 :8000 :8080 :11434"`: apenas `127.0.0.1:8080` (`ultron-core`) e `127.0.0.1:11434` (`Ollama`) em `LISTENING`; `5432` isolado na rede Docker e `8000` desligado (`UltronWorker` em `Ready` até novo logon/start manual).
  - `tailscale funnel status`: `No serve config` (borda pública fechada).
