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
- **Rede Privada:** Mesh VPN via Tailscale (100.64.0.0/10) interligando PC, Oracle VM e celular.
- **Exposição Pública:** Subdomínio DuckDNS com terminação TLS automática via Caddy (apenas HUD e webhooks).

## 3. Divisão do Esquadrão Multi-IA
- **Antigravity (Gemini):** Agente de execução no ambiente local. Cria pastas, arquivos, roda testes locais, gerencia Git e executa as sprints operacionais.
- **Claude:** Arquiteto sênior e auditor de segurança. Foco em arquitetura Spring Boot 3, segurança (JWT/ApiKey), pgvector e revisão de contratos.
- **ChatGPT:** Auditor de qualidade (QA), edge cases, geração de testes unitários e revisões de código cruzadas.
- **Ollama local (RX 6600):** Tarefas automatizadas locais de custo zero (mensagens de commit, resumos de logs, rascunhos e embeddings).

## 4. REGRAS PARA IAs
1. **Leia este arquivo inteiro antes de agir.** Execute no máximo UMA sprint por sessão.
2. **Nunca leia, imprima, crie ou commite arquivos `.env` com valores reais, chaves privadas (`*.key`, `*.pem`) ou credenciais em `05-integrations-vault/`.**
3. **Não altere pastas ou códigos de outras sprints sem necessidade expressa e registrada em `docs/DECISOES.md`.**
4. **Trabalhe em branches de sprint (`sprint/X`) e execute todas as validações do critério de pronto antes de encerrar.**
5. **Ao terminar a sessão:** atualize o bloco `## 7. HANDOFF` abaixo e faça `git commit` com mensagem padronizada (`sprintN: resumo`).
6. **Em dúvida sobre preços, limites de API ou suporte de hardware, NÃO assuma nada:** registre como pendência no HANDOFF.
7. **Nenhum Docker, init.sql ou código de aplicação deve ser criado antes da conclusão do Passo 0 e autorização do usuário.**

## 5. Status das Sprints
- [ ] **Passo 0:** Validação de Risco (VM Oracle ARM, Ollama nativo na RX 6600, Tailscale ping)
- [ ] **Sprint 1:** Infraestrutura, Docker Compose Cloud, Caddyfile e `init.sql` (inclui tabela de conversas)
- [ ] **Sprint 2:** Núcleo Spring Boot mínimo (AiClient, Personas, Circuit Breaker, Ledger)
- [ ] **Sprint 3:** Worker Windows nativo (Governador de hardware, Win32 API, Poller de fila)
- [ ] **Sprint 4:** Deploy na Oracle Cloud, Caddy HTTPS e automação de backup (rclone)
- [ ] **Sprint 5:** Web HUD (PWA React), temas das personas e rotinas de briefing (Cuiabá)
- [ ] **Sprint 6:** Integrações (Telegram, Gmail API read-only, Alexa e RAG com pgvector)

## 6. Modelo de Dados e Esquema de Tabelas
*(Nota: Os comandos SQL correspondentes **NÃO** existem nesta etapa inicial. Eles serão formalmente criados no arquivo `scripts/init.sql` durante a Sprint 1).*

- `ai_providers_pool`: Registro de provedores (Ollama local, AI Studio, Groq, Gemini Pro), cotas diárias, status e reset.
- `ai_token_ledger`: Auditoria contábil de cada chamada (tokens in/out, persona, provedor, latência, timestamp).
- `user_overrides`: Registro de divergências onde o usuário ignorou avisos do Jarvis ou Ultron (memória sarcástica).
- `local_task_queue`: Fila de tarefas para o worker Windows (CODE_FACTORY, FILE_JANITOR, RAG_INDEX).
- `node_heartbeat`: Telemetria de nós ativos e estados (GAMING, WORK, IDLE, ECO).
- `daily_events_inbox`: Mensagens, eventos e faturas capturadas para briefing.
- `project_reports`: Relatórios técnicos gerados pela fábrica de código (Mark I -> Mark II).
- `knowledge_embeddings`: Vetores de documentos com dimensão 768 (`nomic-embed-text`) e índice HNSW.
- **`chat_conversations` e `chat_messages` (Tabela de Conversas):**
  - Armazena sessões de chat, persona ativa, histórico de mensagens com tokens e papéis (user/assistant).
  - *Status:* Modelada conceitualmente; **será implementada no `scripts/init.sql` na Sprint 1**.

## 7. Decisões Arquiteturais
Consulte o histórico formal de decisões em [docs/DECISOES.md](docs/DECISOES.md).

## 8. HANDOFF (Atualizado a cada sessão)
- **Data / IA:** 30/11/2026 - Antigravity (Gemini 3.8 Flash)
- **Sprint atual:** Pré-Sprint (Passo 0 - Governança e Setup Inicial)
- **Concluido nesta sessao:**
  - Criação da pasta raiz fora do OneDrive (`C:\Projetos\jarvis-ultron-system`).
  - Criação do `.gitignore` com bloqueio estrito de segredos, `.env` e chaves.
  - Criação do `.env.example` sanitizado.
  - Definição da governança multi-IA e ponteiros (`GEMINI.md`, `CLAUDE.md`, `AGENTS.md`).
  - Criação do `docs/DECISOES.md`, `README.md` e `CHANGELOG.md`.
  - Descrição da tabela de conversas vinculada para criação no Sprint 1 (`init.sql`).
- **Proximo passo exato:**
  - Daniel revisar os arquivos de governança.
  - Executar o **Passo 0** de validação de risco (sem código):
    1. Instalar Ollama no Windows e validar uso de VRAM na RX 6600 (`ollama ps`).
    2. Provisionar VM ARM na Oracle (preferencialmente PAYG para evitar bloqueio por capacidade e ociosidade).
    3. Conectar nós via Tailscale e testar `tailscale ping`.
- **Comandos para validar:**
  - `git status`
  - `git log --oneline`
- **Problemas e bloqueios:** Nenhum no momento. Aguardando aprovação dos documentos para avançar ao Passo 0.
- **Ultimo commit:** `f24f6bd` (chore(setup): inicializacao da governanca multi-IA e documentacao v5)
