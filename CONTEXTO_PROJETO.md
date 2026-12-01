# CONTEXTO_PROJETO.md (Guia Mestre v5)

## 1. Objetivo
Ecossistema de assistente pessoal distribuído composto por três personas (J.A.R.V.I.S., U.L.T.R.O.N. e V.I.S.Ã.O.).
O núcleo leve roda 24/7 na Oracle Cloud Always Free, o PC com GPU RX 6600 atua como nó operário nativo em períodos ociosos,
e o usuário interage através de um Web HUD / PWA (hospedado na Vercel). O projeto tem como meta R$ 0,00 de custo extra,
com travas ativas contra estouro de cotas e consumo desenfreado de APIs.

## 2. Arquitetura (Resumo)
- **01-cloud-core:** Java 21 + Spring Boot 3 + Postgres 16 (pgvector).
  - *Modo Provisório (Plano B1 / ADR-008):* Roda no próprio PC via Docker (`127.0.0.1:8080:8080`, `mem_limit: 1g`, `.wslconfig` 4 GB) exposto via **Tailscale Funnel** (`*.ts.net`, porta pública `443`). Backup externo via `rclone` obrigatório.
  - *Destino Final:* Oracle Cloud Always Free (ARM, 2 OCPUs, 12 GB RAM) + Caddy (HTTPS) + DuckDNS.
- **02-web-hud:** React + TypeScript + Tailwind CSS (Vite, PWA) hospedado na Vercel. No B1, deve tratar estado `"núcleo offline"`.
- **03-local-worker:** Python 3.12 nativo no Windows 11 (FastAPI porta `8000` restrita ao Tailscale + Ollama nativo `localhost:11434` com RX 6600 8 GB).
- **Rede Privada:** Mesh VPN via Tailscale (100.64.0.0/10) interligando PC (`100.70.163.121`), nuvem futura e celular (notação: nucleo <-> worker).
- **Exposição Pública:** Tailscale Funnel (plano gratuito Personal, portas `443`/`8443`/`10000` -> `127.0.0.1:8080`) no modo B1; DuckDNS + Caddy na Oracle.

## 3. Divisão do Esquadrão Multi-IA
- **Antigravity (Gemini):** Agente principal executor local e automação contínua. Cria pastas, arquivos, roda testes locais, gerencia Git e executa as sprints operacionais.
- **Claude:** Arquiteto sênior e auditor de segurança. Foco em arquitetura Spring Boot 3, segurança (JWT/ApiKey), pgvector e revisão de contratos.
- **ChatGPT / Codex:** Engenharia de código, suítes de testes unitários, edge cases, refatoração e auditoria de qualidade (QA).
- **Grok (xAI) / Groq:** Processamento ultrarrápido na nuvem para diálogos diários, triagem rápida e auditoria de raciocínio.
- **Ollama local (RX 6600):** Operário local gratuito em background para tarefas silenciosas (mensagens de commit, resumos de logs, rascunhos e embeddings via `nomic-embed-text`).

## 4. REGRAS PARA IAs
1. **Leia este arquivo e o documento `docs/GUIA_MESTRE_V4_COMPLETO.txt` antes de agir.** Todos os templates originais (11.1 a 11.14), scripts, tabelas e critérios de pronto detalhados estão disponíveis em texto puro em `docs/GUIA_MESTRE_V4_COMPLETO.txt`. Execute no máximo UMA sprint por sessão.
2. **Nunca leia, imprima, crie ou commite arquivos `.env` com valores reais, chaves privadas (`*.key`, `*.pem`, `*.pfx`, `id_rsa*`) ou credenciais (`credentials*.json`, `token*.json`).**
3. **Não altere pastas ou códigos de outras sprints sem necessidade expressa e registrada em `docs/DECISOES.md`.**
4. **Trabalhe em branches de sprint (`sprint/X`) e execute todas as validações do critério de pronto (definidos em `docs/GUIA_MESTRE_V4_COMPLETO.txt`) antes de encerrar.**
5. **Ao terminar a sessão:** atualize obrigatoriamente o bloco `## 8. HANDOFF` abaixo e faça `git commit` com mensagem padronizada (`sprintN: resumo`).
6. **Em dúvida sobre preços, limites de API ou suporte de hardware, NÃO assuma nada:** registre como pendência no HANDOFF.
7. **Nenhum Docker, init.sql ou código de aplicação deve ser criado antes da conclusão do Passo 0 e autorização do usuário.**
8. **Templates de código do guia:** Copie os templates literalmente, com variáveis limpas (`${DB_USER}`, `$SSH`), sem barras invertidas extras. A `\` no fim de linha dos scripts `.sh` e `.ps1` é continuação de linha, não escape.
9. **Padrão do Worker FastAPI:** No worker Python, declare `app = FastAPI(title="ultron-local-worker", lifespan=lifespan)` logo após a definição da função `lifespan`.

## 5. Status das Sprints
- [ ] **Passo 0 (Em andamento — Validação de Risco):**
  - [x] `0.1` Pasta `C:\JARVIS-ULTRO-VISAO`, Git e repositório remoto no GitHub (`DanirlG7/JARVIS-ULTRO-VISAO`).
  - [x] `0.2` Ollama nativo (RX 6600): validado `100% GPU` com `qwen3:8b` (5.6 GB) e unload < 2s via `keep_alive: 0`. *(Pendente baixar `qwen2.5-coder:7b` e `nomic-embed-text`).*
  - [ ] `0.3` Núcleo (Go/No-Go): Oracle Brasil exigindo CNPJ -> adotado **Plano B1 provisório** (ADR-008: Docker no PC + Tailscale Funnel). *(Pendente instalar WSL2 + Docker Desktop + `.wslconfig` 4 GB e testar disputa de RAM em jogos; Oracle segue como destino final).*
  - [x] `0.4` Tailscale no PC: instalado e autenticado (`cracudo`, IP `100.70.163.121`). Funnel confirmado na doc oficial como gratuito (portas `443`/`8443`/`10000`). *(Pendente ativar MagicDNS/HTTPS + Funnel no painel Tailscale e testar no celular).*
  - [x] `0.5` Domínio público: dispensado no B1 (coberto por `*.ts.net` do Tailscale Funnel).
  - [ ] `0.6` Chaves de API gratuitas (Google AI Studio e Groq) e confirmação de cotas.
- [ ] **Sprint 1:** Infraestrutura, Docker Compose (compatível com PC `127.0.0.1:8080` e Oracle), Caddyfile e `init.sql` (inclui tabelas de conversas e `latency_ms` no ledger)
- [ ] **Sprint 2:** Núcleo Spring Boot mínimo (AiClient, Personas, Circuit Breaker, Ledger)
- [ ] **Sprint 3:** Worker Windows nativo (Governador de hardware, Win32 API, Poller de fila)
- [ ] **Sprint 4:** Automação de deploy, Tailscale Funnel (B1) / Oracle Cloud (final) e backup obrigatório (`rclone`)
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
- ADR-002: Ollama nativo no Windows (RX 6600); fallback principal em `llama-server` com Vulkan (validar no Passo 0).
- ADR-003: Fila de Tarefas no modelo PULL (polling pelo worker).
- ADR-004: Topologia de Rede Híbrida (Tailscale privado + Caddy HTTPS público, notação `<->`).
- ADR-005: Conta Oracle Cloud Always Free sob plano PAYG com alerta de orçamento em US$ 1.
- ADR-006: Protocolo de Governança Multi-IA (Single Source of Truth no Git).
- ADR-007: Adiantamento do SQL da tabela de conversas para o Sprint 1 (`init.sql`).
- ADR-008: Núcleo provisório no PC Local (Plano B1: Docker em `127.0.0.1:8080` + Tailscale Funnel gratuito portas `443`/`8443`/`10000` + `.wslconfig` 4 GB + `rclone` obrigatório), mantendo Oracle como destino final.

## 8. HANDOFF (Atualizado a cada sessão)
- **Data / IA:** 30/11/2026 - Claude (Arquiteto/Auditor) + Antigravity (Executor)
- **Sprint atual:** Pré-Sprint (Passo 0 — Validação de Risco, Go/No-Go concluído para Plano B1)
- **Concluido nesta sessao:**
  - Confirmado bloqueio no cadastro Oracle Brasil (formulário exige CNPJ sem opção Individual).
  - Decisão arquitetural do Claude registrada como **ADR-008** em `docs/DECISOES.md`: adotar **Plano B1** (núcleo provisório no PC via Docker) a custo R$ 0,00, mantendo Oracle como destino final; B2 (e2-micro + Neon) e B3 (VPS paga) rejeitados.
  - **Confirmado na documentação oficial do Tailscale (`tailscale.com/kb/1223/funnel`):** Funnel está incluído em **todos os planos, incluindo o plano gratuito Personal ($0/mês)**, e permite apenas as portas públicas **`443`**, **`8443`** e **`10000`** fazendo proxy para qualquer porta local (ex: `127.0.0.1:8080`).
  - Validado **Passo 0.2 (Ollama + RX 6600):** `qwen3:8b` (5.6 GB) rodou **`100% GPU`** via `ollama ps` e descarregou em < 2s via `keep_alive: 0`.
  - Validado **Passo 0.4 (Tailscale no PC):** instalado e autenticado (`cracudo`, IP `100.70.163.121`).
  - Inventário local do PC: **16 GB RAM total**; WSL2, Docker Desktop e `C:\Users\danie\.wslconfig` ainda **não** estão instalados.
- **Proximo passo exato:**
  1. Instalar WSL2 + Docker Desktop no Windows e criar `C:\Users\danie\.wslconfig` com limite de 4 GB RAM, 4 núcleos e 2 GB swap; testar disputa de RAM com jogo aberto.
  2. Baixar modelos restantes do Passo 0.2: `ollama pull qwen2.5-coder:7b` e `ollama pull nomic-embed-text`.
  3. Ativar MagicDNS + HTTPS Certificates no admin console do Tailscale e validar um teste de `tailscale funnel` na porta `443` (e instalar Tailscale no celular para `tailscale ping`).
  4. Criar chaves de API gratuitas no Google AI Studio e na Groq (Passo 0.6) e registrar limites reais.
  5. Após fechar o Passo 0 e obter aprovação do usuário/auditor, iniciar o **Sprint 1** (branch `sprint/1-infra-db`).
- **Comandos para validar:**
  - `git status`
  - `git log --oneline -n 5`
  - `ollama ps`
  - `& 'C:\Program Files\Tailscale\tailscale.exe' status`
- **Problemas e bloqueios (pendências):**
  - WSL2 + Docker Desktop ainda precisam ser instalados no PC (exige reinicialização do Windows após `wsl --install`).
  - No modo B1 (Sprint 1 e 5): publicar `cloud-core` somente em `127.0.0.1:8080:8080`; HUD na Vercel deve tratar estado `"núcleo offline"`; `BriefingJob` precisa de lógica *catch-up*; backup externo (`rclone`) obrigatório.
  - Oracle segue como meta futura (tentar novamente via suporte/chat Oracle para conta PF com CPF ou quando disponível).
- **Ultimo commit:** ver `git log --oneline -n 1` (anterior: `92e6881`)
