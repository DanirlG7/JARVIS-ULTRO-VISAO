-- Referencia de contrato para a migracao V6__watcher_engine.sql (Blocos 4-6, travas 1 e 10).
-- Copie/adapte para 01-cloud-core/src/main/resources/db/migration/V6__watcher_engine.sql
-- quando as @Entity WatcherProfile e IntelItem entrarem no projeto (V5 ja esta ocupada por V5__jarvis_brain_v5.sql).
--
-- TRAVA 1: a coluna intel_item.embedding (vector(768)) NUNCA deve ser mapeada na @Entity JPA;
--          gravar e consultar somente via JdbcTemplate (padrao KnowledgeRagService).
-- TRAVA 10: CREATE EXTENSION IF NOT EXISTS vector + indice HNSW 768d (vector_cosine_ops)
--           + indice UNIQUE em content_hash (SHA-256 hex de 64 chars).

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS watcher_profile (
  id BIGSERIAL PRIMARY KEY,
  slug VARCHAR(64) NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  keywords TEXT NOT NULL DEFAULT '',
  excluded_keywords TEXT NOT NULL DEFAULT '',
  min_score NUMERIC(4,2) NOT NULL DEFAULT 0.60,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS intel_item (
  id BIGSERIAL PRIMARY KEY,
  profile_id BIGINT REFERENCES watcher_profile(id) ON DELETE SET NULL,
  source VARCHAR(32) NOT NULL,
  title VARCHAR(300) NOT NULL,
  company VARCHAR(160),
  location VARCHAR(160),
  canonical_url TEXT,
  content_hash CHAR(64) NOT NULL UNIQUE,
  summary TEXT NOT NULL,
  raw_excerpt TEXT,
  score NUMERIC(4,2),
  status VARCHAR(24) NOT NULL DEFAULT 'NEW',
  notified_at TIMESTAMPTZ,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_intel_item_status_created
  ON intel_item (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_intel_item_embedding_hnsw
  ON intel_item USING hnsw (embedding vector_cosine_ops);
