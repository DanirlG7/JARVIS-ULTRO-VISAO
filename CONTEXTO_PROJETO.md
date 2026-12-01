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
- **03-local-worker:** Python 3.12 nativo no Windows 11. No B1, fala com o núcleo via `CLOUD_CORE_URL=http://127.0.0.1:8080` (com `X-API-Key`). FastAPI (porta `8000`) com firewall restrito a Tailscale (`100.64.0.0/10`) + interface `vEthernet (WSL*)` (validado na Sprint 3). Ollama nativo estritamente em **`127.0.0.1:11434`** (nunca `0.0.0.0`) com RX 6600 (8 GB).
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
  - [ ] `0.3` Núcleo (Go/No-Go): Oracle Brasil exigindo CNPJ -> adotado **Plano B1 provisório** (ADR-008/009: Docker no PC com `docker-compose.pc.yml`). `C:\Users\danie\.wslconfig` (4 GB RAM, 4 núcleos, 2 GB swap) criado. **Diagnóstico BIOS:** `VirtualizationFirmwareEnabled = False` (Ryzen 5 5600 / Gigabyte B450M AORUS ELITE); pendente ligar `SVM Mode` na BIOS, instalar WSL2 + Docker Desktop e testar disputa de RAM em jogos (**incluindo anti-cheat**). Oracle mantida como destino final.
  - [ ] `0.4` Tailscale: instalado no PC e no celular; `tailscale ping` PC <-> celular validado (212 ms). MagicDNS, HTTPS Certificates (ACME) e atributo `funnel` ativados; Funnel testado em `127.0.0.1:8080` (`HTTP/1.1 200 OK`) e imediatamente desligado com `tailscale funnel reset` (`No serve config`). **Achado real:** bots escanearam a URL em segundos via CT logs chegando ao backend como socket `127.0.0.1` (reforça ADR-009). **Pendente:** validar abertura pelo celular no **4G** (com Tailscale do celular desligado) usando servidor temporário (ou contêiner nginx) e rodar `tailscale funnel reset` ao final.
  - [x] `0.5` Domínio público: dispensado no B1 (coberto por `*.ts.net` do Tailscale Funnel; DuckDNS retorna na migração Oracle).
  - [ ] `0.6` Chaves de API gratuitas (Google AI Studio e Groq) e confirmação dos limites atuais nas páginas oficiais.
  - [ ] `0.7` Travas de custo: **confirmado na doc oficial da Vercel (`vercel.com/docs/plans/hobby` e `vercel.com/docs/plans`, verificado em 01/12/2026):** o plano gratuito **Hobby aplica pausa ao exceder o uso** sem cobrança automática (*Spend Management* / alertas existem apenas em Pro/Enterprise). **Aviso:** uma conta Hobby pausada permanece pausada até o próximo ciclo ou ação manual do usuário (embora o consumo de um HUD pessoal seja mínimo). **Cartão virtual com limite baixo:** opcional enquanto tudo operar em R$ 0,00 (obrigatório caso habilite Oracle/provedores pagos). Pendente confirmar conta Vercel em Hobby sem upgrade/cartão.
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
- **Data / IA:** 01/12/2026 - Antigravity (Executor) aplicando correções da auditoria do Claude (`2c13c07`)
- **Sprint atual:** Pré-Sprint (Passo 0 — correções documentais da revisão do `2c13c07` aplicadas; aguardando testes técnicos e validação final do auditor)
- **Concluido nesta sessao:**
  - Aplicadas as correções da revisão do `2c13c07` pelo Claude (aguardando validação final do auditor):
    1. **ADR-008 e Sprint 1 (Obrigatória):** `profiles: ["so-oracle"]` movido para o override **`docker-compose.pc.yml`**, mantendo `docker-compose.cloud.yml` 100% literal ao template 11.2 (deploy 11.12 na Oracle permanece funcional); adicionada validação `docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml config --services`.
    2. **Item `0.7` (Menor):** atualizadas referências oficiais da Vercel (`vercel.com/docs/plans/hobby` e `vercel.com/docs/plans`, verificado em `01/12/2026`), adotado termo **"pausa ao exceder o uso"** com aviso de conta pausada, e explicitado que cartão virtual fica opcional enquanto operar em R$ 0,00.
    3. **Regra 5 e ADR-010:** unificado padrão único de commit (Conventional Commits `tipo(escopo): resumo`) e definidos os estados do endpoint de inferência na Sprint 3 (`200` em `IDLE`/`WORK`/`ACTIVE`; `503` em `GAMING` e `ECO`).
- **Proximo passo exato:**
  1. Executar teste do Tailscale Funnel em **4G** (servidor HTTP temporário em `$env:TEMP\funnel-teste` com `index.html`, acesso pelo celular no 4G com Tailscale desligado e `tailscale funnel reset` ao final) — Passo `0.4`.
  2. Conferir virtualização no Gerenciador de Tarefas e ligar `SVM Mode` na BIOS (Gigabyte B450M AORUS ELITE).
  3. Instalar `wsl --install` + Docker Desktop (`.wslconfig` 4 GB já criado) e testar disputa de RAM + compatibilidade em jogos (incluindo anti-cheat) — Passo `0.3`.
  4. Criar chaves de API gratuitas no Google AI Studio e Groq + confirmar limites oficiais (`0.6`) e confirmar conta Hobby na Vercel (`0.7`).
- **Comandos para validar:**
  - `git status`
  - `git log --oneline -n 5`
  - `ollama ps`
  - `tailscale funnel status`
- **Problemas e bloqueios:**
  - `SVM Mode` desligado na BIOS bloqueia WSL2/Docker Desktop até o usuário ativar no reboot.
  - Oracle bloqueada no formulário Brasil (mantida como destino final após Plano B1).
  - Limites atuais das APIs gratuitas (Google AI Studio e Groq) ainda não confirmados.
- **Ultimo commit:** `2c13c07` (anterior a este commit; sem `--amend`)
