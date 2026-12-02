# CONTEXTO_PROJETO.md (Guia Mestre v5)

## 1. Objetivo
Ecossistema de assistente pessoal distribuído composto por três personas (J.A.R.V.I.S., U.L.T.R.O.N. e V.I.S.Ã.O.).
No modo provisório (**Plano B1 / ADR-008**), o núcleo leve roda no próprio PC via Docker (portanto **não é 24/7** enquanto hospedado no PC), mantendo a **Oracle Cloud Always Free (24/7)** como destino final assim que o bloqueio de cadastro for resolvido.
O PC com GPU RX 6600 atua como nó operário nativo em períodos ociosos, e o usuário interage através de um Web HUD / PWA (hospedado na Vercel). O projeto tem como meta R$ 0,00 de custo extra, com travas ativas contra estouro de cotas e consumo desenfreado de APIs.

## 2. Arquitetura (Resumo)
- **01-cloud-core:** Java 21 + Spring Boot 3 + Postgres 16 (pgvector).
  - *Modo Provisório (Plano B1 / ADR-008 e ADR-009):* Roda no próprio PC via Docker usando arquivo de override **`docker-compose.pc.yml`** (`127.0.0.1:8080:8080`, `mem_limit: 1g`, `.wslconfig` 4 GB, `host.docker.internal:8000` para falar com o worker), exposto via **Tailscale Funnel** (`*.ts.net`, porta pública `443`). Backup externo via `rclone` obrigatório.
  - *Destino Final:* Oracle Cloud Always Free (ARM, 2 OCPUs, 12 GB RAM) com `docker-compose.cloud.yml` + Caddy (HTTPS) + DuckDNS.
- **02-web-hud:** React + TypeScript + Tailwind CSS (Vite, PWA) hospedado na Vercel. No B1, deve tratar estado `"núcleo offline"`.
- **03-local-worker:** Python 3.12 nativo no Windows 11. No B1, fala com o núcleo via `CLOUD_CORE_URL=http://127.0.0.1:8080` (com `X-API-Key`). FastAPI (porta `8000`) com firewall restrito a Tailscale (`100.64.0.0/10`) + interface WSL/loopback (origem `container -> worker` a validar na Sprint 3). Ollama nativo estritamente em **`127.0.0.1:11434`** (nunca `0.0.0.0`) com RX 6600 (8 GB).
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
2. **Nunca leia, imprima, crie ou commite arquivos `.env` com valores reais, chaves privadas (`*.key`, `*.pem`, `*.pfx`, `id_rsa*`), credenciais (`credentials*.json`, `token*.json`), IPs privados reais ou nomes de conta.**
3. **Não altere pastas ou códigos de outras sprints sem necessidade expressa e registrada em `docs/DECISOES.md`.**
4. **Trabalhe em branches de sprint (`sprint/X`) e execute todas as validações do critério de pronto (definidos em `docs/GUIA_MESTRE_V4_COMPLETO.txt`) antes de encerrar.**
5. **Ao terminar a sessão:** atualize obrigatoriamente o bloco `## 8. HANDOFF` abaixo com o hash real do último commit anterior e faça um novo `git commit` seguindo exclusivamente o padrão **Conventional Commits** (`tipo(escopo): resumo`, ex.: `docs(adr): ...`, `feat(sprint1): ...`). **Nunca use `git commit --amend` em commit já enviado ao remoto.**
6. **Em dúvida sobre preços, limites de API ou suporte de hardware, NÃO assuma nada:** registre como pendência no HANDOFF.
7. **Nenhum Docker, init.sql ou código de aplicação deve ser criado antes da conclusão do Passo 0 e autorização do usuário.**
8. **Templates de código do guia:** Copie os templates literalmente, com variáveis limpas (`${DB_USER}`, `$SSH`), sem barras invertidas extras. A `\` no fim de linha dos scripts `.sh` e `.ps1` é continuação de linha, não escape.
9. **Padrão do Worker FastAPI:** No worker Python, declare `app = FastAPI(title="ultron-local-worker", lifespan=lifespan)` logo após a definição da função `lifespan`.

## 5. Status das Sprints
- [ ] **Passo 0 (Em andamento — Validação de Risco):**
  - [x] `0.1` Pasta `C:\JARVIS-ULTRO-VISAO`, Git e repositório privado remoto no GitHub.
  - [x] `0.2` Ollama nativo (RX 6600): **validado!** Modelo padrão `qwen2.5-coder:7b` (4.8 GB, **`100% GPU`**) e `nomic-embed-text:latest` (335 MB, **`100% GPU`**, 768 dimensões) confirmados via `ollama ps`, com unload < 2s *(achado Sprint 3: `nomic-embed-text` exige `/api/embed` com `input` não vazio + `keep_alive: 0` ou `ollama stop`)*. Modelo `qwen3:8b` já existente foi apenas exploratório; modelo padrão permanece `qwen2.5-coder:7b` (ADR-009).
  - [ ] `0.3` Núcleo (Go/No-Go): Oracle Brasil exigindo CNPJ -> adotado **Plano B1 provisório** (ADR-008/009: Docker no PC com `docker-compose.pc.yml`). `C:\Users\danie\.wslconfig` (4 GB RAM, 4 núcleos, 2 GB swap) criado. **Validado em `01/12/2026`:** `VirtualizationFirmwareEnabled = True`, **WSL2 (`3.0.5.0`, kernel `6.18.58.1-1`, `Ubuntu` v2)** e **Docker Desktop (`v4.101.0`, Docker `29.10.1`)** operando sob `.wslconfig` (`MemTotal = 4108902400` bytes / `3.827 GiB`). **Alerta crítico de RAM (Momentos 1/2/4, fora do repo, sem portas e sem compose):** Momento 1 (`0` contêineres) `2.02 GB` livres (`vmmemWSL 835.7–876.6 MB`); Momento 2 (`passo0-core-teste` `773.8 MiB / 1 GiB` + `passo0-pg-teste` `29.17–31.12 MiB`) **`0.90 GB` livres SEM jogo** (`vmmemWSL 2,419.8 MB`, ~2x o uso dos contêineres, com ~`8.9 GB` em apps abertos); Momento 4 (após limpeza, `docker ps -a` e `ollama ps` vazios) `2.15 GB` livres (`vmmemWSL` retém `~1.45 GB` após parar). **Critério proposto (`>= 2 GB` livres com jogo + contêineres) NÃO atendido ainda.** **Momento 3 decisivo para Go/No-Go do B1:** testar **Valorant + 1 jogo** com contêineres rodando e apps habituais abertos; avaliar `autoMemoryReclaim` (`gradual`|`dropCache` em `[experimental]` no `.wslconfig` + `wsl --shutdown`, conforme doc Microsoft `learn.microsoft.com/en-us/windows/wsl/wsl-config` — exige nova ADR se adotado por alterar template 11.1). Oracle mantida como destino final.
  - [x] `0.4` Tailscale: **concluído!** Instalado no PC e no celular; `tailscale ping` PC <-> celular validado (212 ms). MagicDNS, HTTPS Certificates (ACME) e atributo `funnel` ativados; teste real em **4G** (com Wi-Fi e app Tailscale desligados no celular) abriu `<h1>ola</h1>` via servidor isolado em `127.0.0.1:8080` (`200 OK`) e foi encerrado imediatamente com `tailscale funnel reset` (`No serve config`, pasta temporária removida). *(Achado real de segurança mantido na ADR-009: CT logs atraem bots em segundos com socket local `127.0.0.1`).*
  - [x] `0.5` Domínio público: dispensado no B1 (coberto por `*.ts.net` do Tailscale Funnel; DuckDNS retorna na migração Oracle).
  - [ ] `0.6` Chaves de API gratuitas (Google AI Studio e Groq) e confirmação dos limites atuais nas páginas oficiais: **limites reais da conta verificados em `01/12/2026`** (ver Seção `6.1` abaixo; reconferir mensalmente). **Regra 2 preservada sem exceções:** todo teste envolvendo chaves é executado estritamente pelo usuário em seu terminal local; **nenhuma chave nova passou pelo chat** (sem necessidade de nova rotação). **Status do incidente:** (a) `.env` local ativo e ignorado (`.gitignore:2:.env`), validado pelo usuário com **`Gemini_NOVA HTTP 200`** e **`Groq_NOVA HTTP 200`**; (b) Google AI Studio confirmado em **Nível gratuito / sem faturamento**; (c) varredura `git log --all -G"gsk_[A-Za-z0-9]{10,}|AQ\.[A-Za-z0-9_-]{10,}"` vazia. **Pendente para fechar `0.6`:** (1) limpar o valor duplicado em `GROK_API_KEY=` no `.env` local e (2) provar chaves antigas fora do ar pelo painel (`aistudio.google.com/apikey` e `console.groq.com/keys` sem as antigas listadas; `curl` opcional).
  - [x] `0.7` Travas de custo: **fechado para proteção de custo em `01/12/2026`** (`vercel.com`): plano **Hobby ativo**, **sem método de pagamento/cartão cadastrado**, AI Gateway Credit `$0.00` (`Auto-reload Off`) e *Spend Management* indisponível no Hobby (risco de cobrança = R$ 0,00). **Risco separado de disponibilidade (Sprint 5):** conferido no painel em `01/12/2026` que **não há banner de `paused`/`suspended` no time**; o alerta `"Exceeded free resources"` refere-se a **1 Blob Store público** (`2,680 / 2K` Blob Advanced Operations, `"Limits Exceeded"`, retomada em `28/12/2026`). Recomendado apagar o Blob Store se não estiver mais em uso e reconfirmar antes da Sprint 5 que a conta segue sem pausa/restrição (`vercel.com/docs/functions/usage-and-pricing/legacy-pricing`).
  - [x] `0.8` Contexto mestre (`CONTEXTO_PROJETO.md`), ADRs (`docs/DECISOES.md`), guia integral (`docs/GUIA_MESTRE_V4_COMPLETO.txt`) e ponteiros na raiz.
- [ ] **Sprint 1:** Infraestrutura (branch `sprint/1-infra-db`; NÃO iniciar antes do Passo 0 fechar e autorização do usuário), `docker-compose.cloud.yml` literal (template 11.2) + override `docker-compose.pc.yml` (`caddy` com `profiles: ["so-oracle"]`), `Caddyfile` e `scripts/init.sql` (inclui tabelas de conversas e `latency_ms` no ledger). Validar com `docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml config --services` (`caddy` ausente).
- [ ] **Sprint 2:** Núcleo Spring Boot mínimo (AiClient, Personas, Circuit Breaker, Ledger, rate limit de login por usuário + global em memória, sem `/actuator` exposto, sem *stack trace* em erros, `404` uniforme)
- [ ] **Sprint 3:** Worker Windows nativo (Governador com unload de embedding via ADR-010, Win32 API, Poller em `127.0.0.1:8080`, endpoint Ollama autenticado aceitando `200` em `IDLE`/`WORK`/`ACTIVE` e retornando `503` em `GAMING`/`ECO`, com *allowlist* de modelos, limite de entrada/timeout, contrato prévio e testes `401`/`503`/`200`; medição real `container -> worker` antes de fixar firewall)
- [ ] **Sprint 4:** Automação de deploy, Tailscale Funnel (B1) / Oracle Cloud (final) e backup externo obrigatório (`rclone`)
- [ ] **Sprint 5:** Web HUD (PWA React com estado `"núcleo offline"`), temas das personas e rotinas de briefing (Cuiabá + *catch-up*)
- [ ] **Sprint 6:** Integrações (Telegram, Gmail API read-only, Alexa e RAG com pgvector)

## 6. Modelo de Dados e Esquema de Tabelas
*(Nota: O script `scripts/init.sql` **NÃO** existe nesta etapa de setup. Ele será gerado na Sprint 1 consolidando todas as definições abaixo).*

- `ai_providers_pool`: Provedores, tiers (LOCAL, FREE_POOL, PAID), cotas diárias e status (ACTIVE, COOLDOWN, DISABLED).
- `ai_token_ledger`: Contabilidade de tokens com `tokens_in`, `tokens_out` e **`latency_ms INT`** para auditoria de desempenho.
- `user_overrides`: Registro de divergências onde o usuário ignorou conselhos do Jarvis ou Ultron.
- `local_task_queue`: Fila de tarefas para o worker Windows (CODE_FACTORY, FILE_JANITOR, RAG_INDEX).
- `node_heartbeat`: Telemetria de nós ativos e estados (GAMING, WORK, IDLE, ECO).
- `daily_events_inbox`: Mensagens, eventos e faturas capturadas para briefing matinal.
- `project_reports`: Relatórios técnicos gerados pela fábrica de código (Mark I -> Mark II).
- `knowledge_embeddings`: Vetores de dimensão 768 (`nomic-embed-text`) com índice HNSW.
- **Tabelas de Conversas (Sprint 1):**
  Definição formal a ser inserida no `init.sql`:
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
- ADR-011 (Proposto — texto aprovado pelo auditor em 01/12/2026; promoção aguarda usuário): **uma linha por modelo** em `ai_providers_pool` + colunas (`daily_request_limit`, `requests_used_today`, `rpm_limit`, `tpm_limit`), contagem de **tentativas e `429`** no `ai_token_ledger`, roteamento `ResourceQuotaGovernor` pelo limite mais restritivo (80% tokens ou RPD, padrão `Flash Lite`, `8K TPM` validado na Groq) e **dados sensíveis estritamente no Ollama local** (nunca `FREE_POOL`).

## 8. HANDOFF (Atualizado a cada sessão)
- **Data / IA:** 01/12/2026 - Claude (Auditor, revisão `0860eed..8dc7b0d`) -> Antigravity (Executor)
- **Sprint atual:** Pré-Sprint (Passo 0 — `0.1`, `0.2`, `0.4`, `0.5`, `0.7` [custo] e `0.8` concluídos; `0.3` e `0.6` abertos; Sprint 1 bloqueada até `0.3` e `0.6` fecharem e o usuário autorizar)
- **Concluido nesta sessao:**
  - **Auditoria Claude de `0860eed..8dc7b0d` incorporada:**
    - Commits `e8d2f2f`, `4e99e25` e `8dc7b0d` aprovados e enviados para `origin/main` (`git push` concluído sem `--amend`).
    - Texto da **ADR-011** aprovado pelo auditor e atualizado em [docs/DECISOES.md](docs/DECISOES.md) com os 2 acréscimos obrigatórios (**uma linha por modelo** em `ai_providers_pool`; contar **tentativas e `429`** no `ai_token_ledger`), mantida em `Proposto` até decisão do usuário de promover a `Aprovado`.
  - **Avaliação de `autoMemoryReclaim` (doc oficial Microsoft `learn.microsoft.com/en-us/windows/wsl/wsl-config`):** confirmada existência sob `[experimental]` com valores `disabled`, `gradual` (recuperação gradual de cache ocioso) e `dropCache` (liberação imediata, exigindo `wsl --shutdown`). Adoção em `.wslconfig` exige nova ADR por alterar o template `11.1`.
- **Pendencias para fechar `0.3` (Go/No-Go do Plano B1) e `0.6`:**
  - **`0.3` (alerta de RAM — critério `>= 2 GB` livres NÃO atendido ainda):** no Momento 2 havia apenas `0.90 GB` livres *sem* jogo, e `vmmemWSL` retém `~1.45 GB` após parar os contêineres. Executar **Momento 3** (contêineres descartáveis rodando + apps habituais abertos + **Valorant** primeiro + **1 jogo**) registrando RAM livre, FPS, comportamento do Vanguard/anti-cheat e `ollama ps` vazio para decidir **Go/No-Go do B1** (e se avalia `autoMemoryReclaim` via nova ADR). Confirmar também `"Start Docker Desktop when you sign in"` desmarcado.
  - **`0.6` (fechamento):** (a) Regra 2 mantida sem exceções (testes de chave só pelo usuário); (b) remover valor duplicado de `GROK_API_KEY=` no `.env` local; (c) nenhuma chave nova passou pelo chat (sem nova rotação necessária); (d) provar chaves antigas fora do ar pelo painel (`aistudio.google.com/apikey` e `console.groq.com/keys` sem as antigas listadas; `curl` opcional).
  - **Vercel (antes da Sprint 5):** apagar Blob Store ocioso (`2,680 / 2K`, `"Limits Exceeded"` até `28/12/2026`) e reconfirmar ausência de pausa no time.
- **Proximo passo exato:**
  1. Usuário decidir promoção da `ADR-011` (`Proposto` -> `Aprovado`) + remover `GROK_API_KEY=` duplicado no `.env` local + confirmar pelo painel que as 2 chaves antigas estão ausentes/revogadas (fechando `0.6`).
  2. Executar **Momento 3** do `0.3` (**Valorant** + **1 jogo**, com contêineres descartáveis rodando e apps habituais abertos), registrando RAM livre (`>= 2 GB`?), FPS, anti-cheat e `ollama ps` vazio para decidir **Go/No-Go do Plano B1** (e eventual ADR para `autoMemoryReclaim`).
- **Comandos para validar:**
  - `git status`
  - `git log --oneline -n 6`
  - `git log --all --oneline -G"gsk_[A-Za-z0-9]{10,}|AQ\.[A-Za-z0-9_-]{10,}"`
  - `git log --all --oneline -G"tail[a-z0-9]+\.ts\.net"`
  - `Test-Path .env` e `git check-ignore -v .env`
  - `wsl -l -v` e `& 'C:\Program Files\Docker\Docker\resources\bin\docker.exe' ps -a`
  - `ollama ps`
- **Problemas e bloqueios:**
  - `0.3` em risco de RAM no modo B1 (`0.90 GB` livres no Momento 2 sem jogo; `vmmemWSL` ~2x uso dos contêineres e retém `~1.45 GB` em repouso) — Momento 3 decide Go/No-Go.
  - `0.6` aguardando remoção de `GROK_API_KEY` duplicada do `.env` e confirmação pelo painel de que as chaves antigas estão fora do ar.
  - Blob Store na Vercel com `"Limits Exceeded"` até `28/12/2026` (apagar se ocioso e reconfirmar antes da Sprint 5).
  - `ADR-011` aguardando promoção de `Proposto` para `Aprovado` pelo usuário.
  - Oracle bloqueada no formulário Brasil (mantida como destino final após Plano B1).
- **Ultimo commit:** `8dc7b0d` (sincronizado com `origin/main`; anterior a este commit; sem `--amend`)
