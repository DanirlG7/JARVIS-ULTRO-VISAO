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
  - [ ] `0.3` Núcleo (Go/No-Go): Oracle Brasil exigindo CNPJ -> adotado **Plano B1 provisório** (ADR-008/009: Docker no PC com `docker-compose.pc.yml`). `C:\Users\danie\.wslconfig` (4 GB RAM, 4 núcleos, 2 GB swap) criado. **Diagnóstico BIOS:** `VirtualizationFirmwareEnabled = True` confirmado em `01/12/2026` (`AMD Ryzen 5 5600 6-Core Processor`, `SVM Mode` ativo); pendente instalar WSL2 (`wsl --install` + reboot) + Docker Desktop e testar disputa de RAM em jogos (**incluindo anti-cheat**) com contêineres descartáveis. Oracle mantida como destino final.
  - [x] `0.4` Tailscale: **concluído!** Instalado no PC e no celular; `tailscale ping` PC <-> celular validado (212 ms). MagicDNS, HTTPS Certificates (ACME) e atributo `funnel` ativados; teste real em **4G** (com Wi-Fi e app Tailscale desligados no celular) abriu `<h1>ola</h1>` via servidor isolado em `127.0.0.1:8080` (`200 OK`) e foi encerrado imediatamente com `tailscale funnel reset` (`No serve config`, pasta temporária removida). *(Achado real de segurança mantido na ADR-009: CT logs atraem bots em segundos com socket local `127.0.0.1`).*
  - [x] `0.5` Domínio público: dispensado no B1 (coberto por `*.ts.net` do Tailscale Funnel; DuckDNS retorna na migração Oracle).
  - [ ] `0.6` Chaves de API gratuitas (Google AI Studio e Groq) e confirmação dos limites atuais nas páginas oficiais: **limites reais da conta confirmados em 01/12/2026** (ver resumo abaixo). **Pendente:** usuário confirmar revogação das duas chaves enviadas no chat e guarda local das novas chaves (fora do chat e do Git).
  - [x] `0.7` Travas de custo: **verificado em 01/12/2026 na doc oficial e no painel real (`vercel.com`):** plano **Hobby ativo**, **sem método de pagamento/cartão cadastrado**, AI Gateway Credit `$0.00` com `Auto-reload Off`, e *Spend Management* indisponível no Hobby (pausa ao exceder uso). **Aviso operacional para Sprint 5:** o painel exibe alerta pré-existente `"Exceeded free resources"` (`Blob Advanced Operations 2.7K / 2K`); o `02-web-hud` (Vite estático) não usa Blob, mas confirmar antes do deploy da Sprint 5 se a conta está livre de pausa.
  - [x] `0.8` Contexto mestre (`CONTEXTO_PROJETO.md`), ADRs (`docs/DECISOES.md`), guia integral (`docs/GUIA_MESTRE_V4_COMPLETO.txt`) e ponteiros na raiz.

### Limites Reais Confirmados (Passo 0.6 — 01/12/2026)
- **Google AI Studio (`aistudio.google.com/rate-limit`, Free Tier):**
  - *Alta cota diária (Flash Lite):* `Gemini 3.5 Flash Lite` e `Gemini 3.1 Flash Lite` = **15 RPM / 250K TPM / 500 RPD**.
  - *Flash padrão (cota diária restrita):* `Gemini 4 Hydrogen`, `Gemini 3.8 Flash`, `Gemini 3.6 Flash`, `Gemini 3 Flash` e `Gemini 2.5 Flash` = **5 RPM / 250K TPM / 20 RPD** (`Gemini 2.5 Flash Lite` = **10 RPM / 250K TPM / 20 RPD**).
  - *Gemma abertos:* `Gemma 4 26B` e `Gemma 4 31B` = **30 RPM / 16K TPM / 14.4K RPD**.
  - *Embeddings:* `Gemini Embedding 1` = **100 RPM / 30K TPM / 1K RPD**; `Gemini Embedding 2` = **100 RPM / 30K TPM** *(RPD não exibido na captura)*.
  - *Modelos zerados no Free Tier (`0/0/0`):* `Gemini 4 Neon`, `Gemini 4 Carbon`, `Gemini 4 Argon`, `Gemini 3.1 Pro`, `Gemini 2.5 Pro`, `Gemini 2 Flash`, `Gemini 2 Flash Lite`, `Deep Research Pro Preview`, `Computer Use Preview`.
- **Groq (`console.groq.com/settings/limits`, Free Plan):**
  - *Chat Completions principais:* `qwen/qwen3.8-27b`, `openai/gpt-oss-120b` e `openai/gpt-oss-20b` = **30 RPM / 1K RPD / 8K TPM / 200K TPD**; `allam-2-7b` = **30 RPM / 7K RPD / 6K TPM / 500K TPD**; `openai/gpt-oss-safeguard-20b` = **3 RPM / 1K RPD / 2K TPM / 200K TPD**; `meta-llama/llama-prompt-guard-2-22m` e `86m` = **30 RPM / 14.4K RPD / 15K TPM / 500K TPD**.
  - *Audio / TTS:* `whisper-large-v3` e `whisper-large-v3-turbo` = **20 RPM / 2K RPD / 7.2K s/h / 28.8K s/dia**; `canopylabs/orpheus-v1-english` e `orpheus-arabic-saudi` = **10 RPM / 100 RPD / 1.2K TPM / 3.6K TPD**.
- **Impacto para Sprints 1–2:** substituir os *placeholders* do `init.sql` (`450000` / `200000`) considerando que no AI Studio o gargalo real é **RPD** (`500 RPD` em `Flash Lite` vs apenas `20 RPD` em `Flash` padrão) e na Groq o gargalo por minuto é **`8K TPM`** (exige prompts enxutos comprimidos pela V.I.S.Ã.O., com `200K TPD` confirmado).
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

## 8. HANDOFF (Atualizado a cada sessão)
- **Data / IA:** 01/12/2026 - Antigravity (Gemini)
- **Sprint atual:** Pré-Sprint (Passo 0 — `0.1`, `0.2`, `0.4`, `0.5`, `0.7` e `0.8` concluídos; `0.6` com limites reais confirmados e pendente rotação de chaves; `0.3` com `SVM Mode` ativo e pendente WSL2/Docker; bloqueio Sprint 1 mantido até `0.3` e `0.6` fecharem e o usuário autorizar)
- **Concluido nesta sessao:**
  - **Passo `0.3` (SVM confirmado no working tree + revalidação local):** preservado o registro de `VirtualizationFirmwareEnabled = True` (`AMD Ryzen 5 5600 6-Core Processor`, `SVM Mode` ativo na BIOS) gravado às 20:24:11; revalidado localmente que `wsl --status` indica WSL não instalado, `C:\Program Files\Docker\Docker\Docker Desktop.exe` retorna `False` e `winget` está disponível.
  - **Passo `0.7` concluído (`vercel.com`):** verificado no painel real da Vercel que a conta está no plano **Hobby (Active)**, **sem método de pagamento/cartão cadastrado**, AI Gateway Credit `$0.00` (`Auto-reload Off`) e *Spend Management* indisponível no Hobby. Registrado alerta pré-existente `"Exceeded free resources"` (`Blob Advanced Operations 2.7K / 2K`) para conferência antes da Sprint 5.
  - **Passo `0.6` (limites oficiais confirmados):** registrados os limites reais das contas Google AI Studio (`500 RPD` em `Gemini 3.5/3.1 Flash Lite`, `20 RPD` em `Flash` padrão, `14.4K RPD / 16K TPM` em `Gemma 4 26B/31B`) e Groq (`30 RPM / 1K RPD / 8K TPM / 200K TPD` em `qwen/qwen3.8-27b` e `gpt-oss-120b/20b`), com notas para `init.sql` e `ResourceQuotaGovernor`.
- **Proximo passo exato:**
  1. Usuário revogar as duas chaves enviadas no chat (`aistudio.google.com/apikey` e `console.groq.com/keys`), gerar chaves novas localmente (sem enviar no chat) e confirmar para fechar o `0.6`.
  2. Em PowerShell como **Administrador**, executar `wsl --install` e reiniciar o Windows quando solicitado (`Passo 0.3`).
  3. Após reiniciar, instalar Docker Desktop (`winget install Docker.DockerDesktop` ou instalador oficial), confirmar WSL2 usando `.wslconfig` (4 GB) e testar disputa de RAM + compatibilidade em jogos (incluindo anti-cheat) com contêineres descartáveis (sem arquivos do projeto, Regra 7), enviando print do Gerenciador de Tarefas (`Passo 0.3`).
- **Comandos para validar:**
  - `git status`
  - `git log --oneline -n 5`
  - `wsl --status`
  - `docker --version`
  - `ollama ps`
  - `& 'C:\Program Files\Tailscale\tailscale.exe' funnel status`
- **Problemas e bloqueios:**
  - WSL2 e Docker Desktop ainda não instalados (requerem PowerShell Administrador para `wsl --install` e reinicialização do Windows).
  - Chaves Gemini e Groq enviadas em texto claro no chat aguardam confirmação de revogação/rotação pelo usuário (`0.6`).
  - Painel Vercel Hobby exibe alerta pré-existente `"Exceeded free resources"` (`Blob Advanced Operations 2.7K / 2K`) — checar se afeta deploy antes da Sprint 5 (`02-web-hud` não usa Blob).
  - Oracle bloqueada no formulário Brasil (mantida como destino final após Plano B1).
- **Ultimo commit:** `5707932` (anterior a este commit; sem `--amend`)
