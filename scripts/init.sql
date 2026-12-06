CREATE EXTENSION IF NOT EXISTS vector;

-- ADR-011: uma linha por modelo e colunas de cota real (RPD, RPM, TPM)
CREATE TABLE ai_providers_pool (
  id SERIAL PRIMARY KEY,
  provider_name VARCHAR(80) UNIQUE NOT NULL,
  tier VARCHAR(20) NOT NULL CHECK (tier IN ('LOCAL','FREE_POOL','PAID')),
  daily_token_limit BIGINT CHECK (daily_token_limit IS NULL OR daily_token_limit >= 0),
  tokens_used_today BIGINT NOT NULL DEFAULT 0,
  daily_request_limit INT CHECK (daily_request_limit IS NULL OR daily_request_limit >= 0),
  requests_used_today INT NOT NULL DEFAULT 0,
  rpm_limit INT CHECK (rpm_limit IS NULL OR rpm_limit >= 0),
  tpm_limit INT CHECK (tpm_limit IS NULL OR tpm_limit >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
         CHECK (status IN ('ACTIVE','COOLDOWN','DISABLED')),
  reset_at TIMESTAMP NOT NULL DEFAULT (date_trunc('day', now()) + interval '1 day')
);

-- Fonte dos limites: paineis reais da conta em 01/12/2026 (reconferir mensalmente; ADR-011).
-- PLACEHOLDER EXPLICITO: daily_token_limit = NULL onde o provedor nao informa TPD (sem inventar valores).
INSERT INTO ai_providers_pool (
  provider_name, tier, daily_token_limit, daily_request_limit, rpm_limit, tpm_limit, status
) VALUES
  -- LOCAL (Passo 0.2 / ADR-009): sem teto de API externa (placeholders explicitos NULL)
  ('ollama-qwen-7b',                'LOCAL',     NULL,   NULL,  NULL, NULL,   'ACTIVE'),
  ('ollama-nomic-embed-text',       'LOCAL',     NULL,   NULL,  NULL, NULL,   'ACTIVE'),

  -- FREE_POOL Google AI Studio: painel nao informa TPD -> daily_token_limit = NULL (placeholder explicito)
  -- Roteamento padrao do dia a dia (Flash Lite - 500 RPD; ADR-011)
  ('google:gemini-3.5-flash-lite',  'FREE_POOL', NULL,   500,   15,   250000, 'ACTIVE'),
  ('google:gemini-3.1-flash-lite',  'FREE_POOL', NULL,   500,   15,   250000, 'ACTIVE'),
  -- Gemma 4 abertos (14.4K RPD, 16K TPM)
  ('google:gemma-4-31b-it',         'FREE_POOL', NULL,   14400, 30,   16000,  'ACTIVE'),
  ('google:gemma-4-26b-a4b-it',     'FREE_POOL', NULL,   14400, 30,   16000,  'ACTIVE'),
  -- Embedding Google (1K RPD, 30K TPM): DISABLED pela ADR-011 ponto 5 (dados sensiveis/RAG 768d ficam so no ollama-nomic-embed-text local)
  ('google:gemini-embedding-001',   'FREE_POOL', NULL,   1000,  100,  30000,  'DISABLED'),
  -- Modelos Flash padrao (20 RPD): fora do roteamento do dia a dia pela ADR-011
  ('google:gemini-4-hydrogen',      'FREE_POOL', NULL,   20,    5,    250000, 'DISABLED'),
  ('google:gemini-3.8-flash',       'FREE_POOL', NULL,   20,    5,    250000, 'DISABLED'),
  ('google:gemini-3.6-flash',       'FREE_POOL', NULL,   20,    5,    250000, 'DISABLED'),
  ('google:gemini-3-flash-preview', 'FREE_POOL', NULL,   20,    5,    250000, 'DISABLED'),
  ('google:gemini-2.5-flash',       'FREE_POOL', NULL,   20,    5,    250000, 'DISABLED'),
  ('google:gemini-2.5-flash-lite',  'FREE_POOL', NULL,   20,    10,   250000, 'DISABLED'),

  -- FREE_POOL Groq (console.groq.com/settings/limits em 01/12/2026: TPD informado pelo painel)
  ('groq:qwen/qwen3.8-27b',         'FREE_POOL', 200000, 1000,  30,   8000,   'ACTIVE'),
  ('groq:openai/gpt-oss-120b',      'FREE_POOL', 200000, 1000,  30,   8000,   'ACTIVE'),
  ('groq:openai/gpt-oss-20b',       'FREE_POOL', 200000, 1000,  30,   8000,   'ACTIVE'),
  ('groq:allam-2-7b',               'FREE_POOL', 500000, 7000,  30,   6000,   'ACTIVE'),

  -- PAID (Template 11.4): desativado por padrao
  ('gemini-pro-paid',               'PAID',      0,      0,     0,    0,      'DISABLED');

-- Template 11.4 + latency_ms + ADR-011 (contagem de tentativas e 429)
CREATE TABLE ai_token_ledger (
  id BIGSERIAL PRIMARY KEY,
  provider_name VARCHAR(80) NOT NULL,
  persona VARCHAR(20) NOT NULL CHECK (persona IN ('JARVIS','ULTRON','VISAO')),
  tokens_in INT NOT NULL DEFAULT 0,
  tokens_out INT NOT NULL DEFAULT 0,
  latency_ms INT,
  attempt_count INT NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  http_status INT,
  rate_limited_429_count INT NOT NULL DEFAULT 0 CHECK (rate_limited_429_count >= 0),
  created_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_ledger_created ON ai_token_ledger (created_at);
CREATE INDEX idx_ledger_provider_created ON ai_token_ledger (provider_name, created_at);

CREATE TABLE user_overrides (
  id BIGSERIAL PRIMARY KEY,
  topic VARCHAR(200) NOT NULL,
  jarvis_advice TEXT,
  ultron_warning TEXT,
  user_choice TEXT NOT NULL,
  failed_later BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE local_task_queue (
  id BIGSERIAL PRIMARY KEY,
  task_type VARCHAR(40) NOT NULL,   -- CODE_FACTORY, FILE_JANITOR, RAG_INDEX
  payload_json JSONB NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
         CHECK (status IN ('PENDING','RUNNING','DONE','FAILED')),
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  completed_at TIMESTAMP
);
CREATE INDEX idx_queue_status ON local_task_queue (status, created_at);

CREATE TABLE node_heartbeat (
  node_name VARCHAR(50) PRIMARY KEY,
  state VARCHAR(20) NOT NULL,        -- GAMING, WORK, IDLE, ECO, ACTIVE
  last_seen TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE daily_events_inbox (
  id BIGSERIAL PRIMARY KEY,
  source VARCHAR(50) NOT NULL,
  category VARCHAR(40) NOT NULL,
  summary TEXT NOT NULL,
  due_date TIMESTAMP,
  priority VARCHAR(15) NOT NULL DEFAULT 'NORMAL',
  acknowledged BOOLEAN NOT NULL DEFAULT FALSE
);
-- ADR-014: unicidade diaria por tipo para briefings/fechamentos agendados sem impedir multiplos itens de inbox
CREATE UNIQUE INDEX idx_daily_events_unique_job
  ON daily_events_inbox (source, category)
  WHERE source IN ('BRIEFING_JOB', 'CLOSING_JOB');

CREATE TABLE project_reports (
  id BIGSERIAL PRIMARY KEY,
  project_name VARCHAR(120) NOT NULL,
  original_prompt TEXT NOT NULL,
  architecture_summary TEXT,
  future_improvements TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT now()
);

CREATE TABLE knowledge_embeddings (
  id BIGSERIAL PRIMARY KEY,
  pillar VARCHAR(60) NOT NULL,
  file_path TEXT NOT NULL,
  content_chunk TEXT NOT NULL,
  embedding vector(768)             -- nomic-embed-text
);
CREATE INDEX idx_knowledge_hnsw ON knowledge_embeddings
  USING hnsw (embedding vector_cosine_ops);

-- ADR-007: tabelas de conversas adiantadas para o Sprint 1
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
