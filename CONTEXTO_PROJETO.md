# CONTEXTO_PROJETO.md (Guia Mestre v5)

## 1. Objetivo
Ecossistema de assistente pessoal distribuído composto por três personas (J.A.R.V.I.S., U.L.T.R.O.N. e V.I.S.Ã.O.).
O núcleo leve roda 24/7 na Oracle Cloud Always Free, o PC com GPU RX 6600 atua como nó operário nativo em períodos ociosos,
e o usuário interage através de um Web HUD / PWA (hospedado na Vercel). O projeto tem como meta R$ 0,00 de custo extra,
com travas ativas contra estouro de cotas e consumo desenfreado de APIs.

## 2. Arquitetura (Resumo)
- **01-cloud-core:** Java 21 + Spring Boot 3 + Postgres 16 (pgvector) + Caddy (HTTPS) na Oracle Cloud ARM (2 OCPUs, 12 GB RAM).
- **02-web-hud:** React + TypeScript + Tailwind CSS (Vite, PWA) hospedado na Vercel.
- **03-local-worker:** Python 3.12 nativo no Windows 11 (FastAPI + Ollama nativo com RX 6600 8 GB).
- **Rede Privada:** Mesh VPN via Tailscale (100.64.0.0/10) interligando PC, Oracle VM e celular (notação: nucleo <-> worker).
- **Exposição Pública:** Subdomínio DuckDNS com terminação TLS automática via Caddy (apenas HUD e webhooks).

## 3. Divisão do Esquadrão Multi-IA
- **Antigravity (Gemini):** Agente de execução no ambiente local. Cria pastas, arquivos, roda testes locais, gerencia Git e executa as sprints operacionais.
- **Claude:** Arquiteto sênior e auditor de segurança. Foco em arquitetura Spring Boot 3, segurança (JWT/ApiKey), pgvector e revisão de contratos.
- **ChatGPT:** Auditor de qualidade (QA), edge cases, geração de testes unitários e revisões de código cruzadas.
- **Ollama local (RX 6600):** Tarefas automatizadas locais de custo zero (mensagens de commit, resumos de logs, rascunhos e embeddings).

## 4. REGRAS PARA IAs
1. **Leia este arquivo e o documento `docs/GUIA_MESTRE_V4.md` antes de agir.** Todos os templates originais (11.1 a 11.14) e critérios de pronto detalhados estão disponíveis em texto puro em `docs/GUIA_MESTRE_V4.md`. Execute no máximo UMA sprint por sessão.
2. **Nunca leia, imprima, crie ou commite arquivos `.env` com valores reais, chaves privadas (`*.key`, `*.pem`, `*.pfx`, `id_rsa*`) ou credenciais (`credentials*.json`, `token*.json`).**
3. **Não altere pastas ou códigos de outras sprints sem necessidade expressa e registrada em `docs/DECISOES.md`.**
4. **Trabalhe em branches de sprint (`sprint/X`) e execute todas as validações do critério de pronto (definidos em `docs/GUIA_MESTRE_V4.md`) antes de encerrar.**
5. **Ao terminar a sessão:** atualize obrigatoriamente o bloco `## 8. HANDOFF` abaixo e faça `git commit` com mensagem padronizada (`sprintN: resumo`).
6. **Em dúvida sobre preços, limites de API ou suporte de hardware, NÃO assuma nada:** registre como pendência no HANDOFF.
7. **Nenhum Docker, init.sql ou código de aplicação deve ser criado antes da conclusão do Passo 0 e autorização do usuário.**
8. **Templates de código do guia:** Copie os templates literalmente, com variáveis limpas (`${DB_USER}`, `$SSH`), sem barras invertidas extras. A `\` no fim de linha dos scripts `.sh` e `.ps1` é continuação de linha, não escape.
9. **Padrão do Worker FastAPI:** No worker Python, declare `app = FastAPI(title="ultron-local-worker", lifespan=lifespan)` logo após a definição da função `lifespan`.

## 5. Status das Sprints
- [ ] **Passo 0:** Validação de Risco (VM Oracle ARM com alerta de US$ 1, Ollama nativo na RX 6600 com fallback Vulkan, Tailscale ping)
- [ ] **Sprint 1:** Infraestrutura, Docker Compose Cloud, Caddyfile e `init.sql` (inclui tabelas de conversas e `latency_ms` no ledger)
- [ ] **Sprint 2:** Núcleo Spring Boot mínimo (AiClient, Personas, Circuit Breaker, Ledger)
- [ ] **Sprint 3:** Worker Windows nativo (Governador de hardware, Win32 API, Poller de fila)
- [ ] **Sprint 4:** Deploy na Oracle Cloud, Caddy HTTPS e automação de backup (rclone)
- [ ] **Sprint 5:** Web HUD (PWA React), temas das personas e rotinas de briefing (Cuiabá)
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
- ADR-002: Ollama nativo com fallback principal em `llama-server` (Vulkan) para a RX 6600.
- ADR-003: Fila de Tarefas no modelo PULL (polling pelo worker).
- ADR-004: Topologia de Rede Híbrida (Tailscale privado + Caddy HTTPS público, notação `<->`).
- ADR-005: Conta Oracle Cloud Always Free sob plano PAYG com alerta de orçamento em US$ 1.
- ADR-006: Protocolo de Governança Multi-IA (Single Source of Truth no Git).
- ADR-007: Adiantamento do SQL da tabela de conversas para o Sprint 1 (`init.sql`).

## 8. HANDOFF (Atualizado a cada sessão)
- **Data / IA:** 30/11/2026 - Antigravity (Gemini 3.8 Flash)
- **Sprint atual:** Pré-Sprint (Passo 0 - Governança e Setup Inicial - Revisão 2)
- **Concluido nesta sessao:**
  - Adicionado `docs/GUIA_MESTRE_V4.md` em texto puro com todos os templates originais (11.1 a 11.14) e critérios de pronto.
  - Atualizado `.gitignore` com blindagem para `.env.*`, `*.pfx`, `*.p12`, `id_rsa*`, `credentials*.json`, `token*.json`, `rclone.conf` e `*.sql.gz`.
  - Corrigida referência da regra 5 para apontar exatamente para a seção `## 8. HANDOFF`.
  - Padronizadas as tabelas `chat_conversations` e `chat_messages` com o DDL exato documentado para a Sprint 1.
  - Registrada a coluna `latency_ms INT` no `ai_token_ledger` para a Sprint 1.
  - Adicionadas regras de templates limpos e padrão `app = FastAPI(..., lifespan=lifespan)`.
  - Atualizadas ADR-002 (fallback Vulkan), ADR-004 (notação `<->`) e ADR-005 (alerta de orçamento de US$ 1 na Oracle).
- **Proximo passo exato:**
  - Daniel conferir os ajustes finais.
  - Executar o **Passo 0** de validação de risco (sem código de aplicação):
    1. Instalar Ollama no Windows e validar uso de VRAM na RX 6600 (`ollama ps`); se necessário testar Vulkan.
    2. Ativar alerta de US$ 1 na console da Oracle e provisionar VM ARM `VM.Standard.A1.Flex`.
    3. Conectar nós via Tailscale e validar com `tailscale ping`.
- **Comandos para validar:**
  - `git status`
  - `git log --oneline`
- **Problemas e bloqueios:** Nenhum. Repositório 100% pronto para iniciar o Passo 0 assim que autorizado.
- **Ultimo commit:** `ff6578a` (chore(governance): incorpora os 6 ajustes de governanca e adiciona guia mestre v4 integral)
