-- ADR-018: Preferencias aprendidas, triagem Gmail local, memoria comprimida V.I.S.A.O., RAG pgvector e seed Whisper STT

CREATE TABLE user_preferences (
  id BIGSERIAL PRIMARY KEY,
  pref_key VARCHAR(80) UNIQUE NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'GERAL',
  pref_value TEXT NOT NULL,
  source VARCHAR(30) NOT NULL DEFAULT 'LEARNED'
         CHECK (source IN ('MANUAL','LEARNED','OVERRIDE','INFERRED')),
  confidence NUMERIC(3,2) NOT NULL DEFAULT 0.80 CHECK (confidence >= 0.00 AND confidence <= 1.00),
  reinforcement_count INT NOT NULL DEFAULT 1 CHECK (reinforcement_count >= 1),
  sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_used_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT now(),
  updated_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_user_preferences_active ON user_preferences (active, category, confidence DESC);

CREATE TABLE gmail_triage_log (
  id BIGSERIAL PRIMARY KEY,
  gmail_message_id VARCHAR(128) UNIQUE NOT NULL,
  classification VARCHAR(32) NOT NULL,
  priority VARCHAR(15) NOT NULL DEFAULT 'NORMAL',
  inbox_event_id BIGINT REFERENCES daily_events_inbox(id) ON DELETE SET NULL,
  triaged_at TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX idx_gmail_triage_triaged_at ON gmail_triage_log (triaged_at DESC);

ALTER TABLE chat_conversations
  ADD COLUMN IF NOT EXISTS compressed_summary TEXT,
  ADD COLUMN IF NOT EXISTS compressed_up_to_message_id BIGINT,
  ADD COLUMN IF NOT EXISTS contains_sensitive BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE local_task_queue
  ADD COLUMN IF NOT EXISTS result_json JSONB;

ALTER TABLE knowledge_embeddings
  ADD COLUMN IF NOT EXISTS chunk_index INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS content_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS idx_knowledge_path_chunk
  ON knowledge_embeddings (file_path, chunk_index);

-- Groq Speech-to-Text (whisper-large-v3-turbo: 20 RPM / 2K RPD; ADR-018 / Secao 6.1)
INSERT INTO ai_providers_pool (
  provider_name, tier, daily_token_limit, daily_request_limit, rpm_limit, tpm_limit, status
) VALUES (
  'groq:whisper-large-v3-turbo', 'FREE_POOL', NULL, 2000, 20, NULL, 'ACTIVE'
) ON CONFLICT (provider_name) DO NOTHING;
