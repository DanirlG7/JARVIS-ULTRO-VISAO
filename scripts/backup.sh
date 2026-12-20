#!/usr/bin/env bash
# scripts/backup.sh (roda na VM Oracle via cron ou no PC Plano B1 via Agendador/Git Bash)
set -euo pipefail

cd "$(dirname "$0")/.."

ENV_FILE="${ENV_FILE:-.env}"
CONTAINER="${BACKUP_CONTAINER:-ultron-db}"
DB_NAME="${BACKUP_DB_NAME:-jarvis_ultron}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
LOCAL_ONLY=false
DRY_RUN=false
VERIFY_RESTORE=false
RESTORE_TARGET_FILE=""

usage() {
  cat <<'EOF'
Uso: ./scripts/backup.sh [--env-file ARQUIVO] [--container NOME] [--db NOME] [--local-only] [--dry-run] [--verify-restore [ARQUIVO]]
  --env-file PATH          Arquivo .env (padrao: .env)
  --container NOME         Container Postgres (padrao: ultron-db)
  --db NOME                Nome do banco (padrao: jarvis_ultron)
  --local-only             Nao envia para rclone (apenas diagnostico manual; ADR-008 exige rclone em producao/B1)
  --dry-run                Valida pre-requisitos sem gerar dump ou apagar arquivos
  --verify-restore [FILE]  Testa restore do backup mais recente (ou FILE) em container limpo temporario
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --env-file)
      [ "$#" -ge 2 ] || { echo "ERRO: --env-file exige um caminho." >&2; exit 2; }
      ENV_FILE="$2"; shift 2 ;;
    --container)
      [ "$#" -ge 2 ] || { echo "ERRO: --container exige um nome." >&2; exit 2; }
      CONTAINER="$2"; shift 2 ;;
    --db)
      [ "$#" -ge 2 ] || { echo "ERRO: --db exige um nome." >&2; exit 2; }
      DB_NAME="$2"; shift 2 ;;
    --local-only) LOCAL_ONLY=true; shift ;;
    --dry-run) DRY_RUN=true; shift ;;
    --verify-restore)
      VERIFY_RESTORE=true
      if [ "$#" -ge 2 ] && [[ "$2" != --* ]]; then
        RESTORE_TARGET_FILE="$2"
        shift 2
      else
        shift
      fi ;;
    -h|--help) usage; exit 0 ;;
    *) echo "ERRO: argumento desconhecido: $1" >&2; usage >&2; exit 2 ;;
  esac
done

read_env_var() {
  local file="$1"
  local key="$2"
  local line=""
  local raw=""
  line=$(grep -E "^[[:space:]]*${key}=" "$file" | tail -n 1 || true)
  [ -n "$line" ] || return 0
  raw="${line#*=}"
  raw="${raw%$'\r'}"
  if [[ "$raw" == \'*\' ]]; then
    raw="${raw#\'}"
    raw="${raw%\'}"
  elif [[ "$raw" == \"*\" ]]; then
    raw="${raw#\"}"
    raw="${raw%\"}"
  fi
  printf '%s' "$raw"
}

[ -f "$ENV_FILE" ] || { echo "ERRO: arquivo '$ENV_FILE' nao encontrado." >&2; exit 1; }

DB_USER=$(read_env_var "$ENV_FILE" "DB_USER")
DB_PASSWORD=$(read_env_var "$ENV_FILE" "DB_PASSWORD")
NEON_DIRECT_URL="${NEON_DIRECT_URL:-$(read_env_var "$ENV_FILE" "NEON_DIRECT_URL")}"
RCLONE_REMOTE=$(read_env_var "$ENV_FILE" "RCLONE_REMOTE")
WORKER_API_KEY=$(read_env_var "$ENV_FILE" "WORKER_API_KEY")
BACKUP_REPORT_URL=$(read_env_var "$ENV_FILE" "BACKUP_REPORT_URL")
BACKUP_REPORT_URL="${BACKUP_REPORT_URL:-http://127.0.0.1:8080/api/internal/backups}"

# Ignora placeholders de NEON_DIRECT_URL
case "${NEON_DIRECT_URL:-}" in
  *ep-seu-endpoint*|*troque-esta-senha*) NEON_DIRECT_URL="" ;;
esac

if [ -n "${NEON_DIRECT_URL:-}" ]; then
  if [[ "$NEON_DIRECT_URL" == *"-pooler."* ]]; then
    echo "ERRO: NEON_DIRECT_URL nao pode apontar para endpoint '-pooler' (PgBouncer); use a URL direta do Neon (trava 9)." >&2
    exit 1
  fi
fi

report_backup_to_core() {
  local b_date="$1"
  local b_file="$2"
  local b_bytes="$3"
  local b_remote="$4"
  local b_restore="$5"
  local b_status="$6"

  command -v curl >/dev/null 2>&1 || return 0
  [ -n "${WORKER_API_KEY:-}" ] || return 0
  case "$WORKER_API_KEY" in
    gerar-com-openssl-rand-hex-32|mesma-chave-do-nucleo|changeme) return 0 ;;
  esac

  local payload
  payload=$(printf '{"backupDate":"%s","fileName":"%s","sizeBytes":%s,"remoteSynced":%s,"verifiedRestore":%s,"status":"%s"}' \
    "$b_date" "$b_file" "$b_bytes" "$b_remote" "$b_restore" "$b_status")

  curl -fsS -m 5 -X POST "$BACKUP_REPORT_URL" \
    -H "Content-Type: application/json" \
    -H "X-API-Key: $WORKER_API_KEY" \
    -d "$payload" >/dev/null 2>&1 || true
}

if [ -z "${NEON_DIRECT_URL:-}" ] || [ "$VERIFY_RESTORE" = true ]; then
  [ -n "$DB_USER" ] || { echo "ERRO: DB_USER nao definido em '$ENV_FILE'." >&2; exit 1; }
  [ -n "$DB_PASSWORD" ] || { echo "ERRO: DB_PASSWORD nao definido em '$ENV_FILE'." >&2; exit 1; }
  command -v docker >/dev/null 2>&1 || { echo "ERRO: docker nao encontrado no PATH." >&2; exit 1; }
else
  command -v pg_dump >/dev/null 2>&1 || { echo "ERRO: pg_dump nao encontrado no PATH (instale postgresql-client-16+)." >&2; exit 1; }
fi
command -v gzip >/dev/null 2>&1 || { echo "ERRO: gzip nao encontrado no PATH." >&2; exit 1; }

if ! command -v rclone >/dev/null 2>&1 && [ -n "${LOCALAPPDATA:-}" ]; then
  if command -v cygpath >/dev/null 2>&1; then
    WINGET_LINKS_DIR="$(cygpath -u "$LOCALAPPDATA")/Microsoft/WinGet/Links"
    if [ -x "$WINGET_LINKS_DIR/rclone.exe" ]; then
      PATH="$PATH:$WINGET_LINKS_DIR"
    fi
  fi
fi

if [ "$VERIFY_RESTORE" = false ] && [ "$LOCAL_ONLY" = false ]; then
  if ! command -v rclone >/dev/null 2>&1; then
    echo "ERRO: rclone nao encontrado. Instale o rclone e configure o remote (ADR-008), ou use --local-only para diagnostico." >&2
    exit 1
  fi
  if [ -z "${RCLONE_REMOTE:-}" ]; then
    echo "ERRO: RCLONE_REMOTE vazio em '$ENV_FILE'. Backup externo via rclone e obrigatorio (ADR-008)." >&2
    exit 1
  fi
fi

DIR="${BACKUP_DIR:-$(pwd)/backups}"

if [ "$VERIFY_RESTORE" = true ]; then
  command -v gunzip >/dev/null 2>&1 || { echo "ERRO: gunzip nao encontrado no PATH." >&2; exit 1; }
  if [ -z "$RESTORE_TARGET_FILE" ]; then
    RESTORE_TARGET_FILE=$(ls -1t "$DIR"/ultron_*.sql.gz 2>/dev/null | head -n 1 || true)
  fi
  [ -n "$RESTORE_TARGET_FILE" ] && [ -f "$RESTORE_TARGET_FILE" ] || {
    echo "ERRO: nenhum arquivo ultron_*.sql.gz encontrado para testar restore em '$DIR'." >&2
    exit 1
  }
  gzip -t "$RESTORE_TARGET_FILE" || { echo "ERRO: arquivo '$RESTORE_TARGET_FILE' falhou em gzip -t." >&2; exit 1; }

  RESTORE_CONTAINER="ultron-db-restore-test"
  cleanup_restore() {
    MSYS_NO_PATHCONV=1 docker rm -f -v "$RESTORE_CONTAINER" >/dev/null 2>&1 || true
  }
  trap cleanup_restore EXIT
  cleanup_restore

  if [ "$DRY_RUN" = true ]; then
    echo "[DRY-RUN] Restore validado para arquivo=$(basename "$RESTORE_TARGET_FILE"), db=$DB_NAME"
    exit 0
  fi

  echo "[restore-test] Subindo banco limpo temporario '$RESTORE_CONTAINER'..."
  MSYS_NO_PATHCONV=1 docker run -d --name "$RESTORE_CONTAINER" \
    -e POSTGRES_DB="$DB_NAME" \
    -e POSTGRES_USER="$DB_USER" \
    -e POSTGRES_PASSWORD="$DB_PASSWORD" \
    pgvector/pgvector:0.8.7-pg16 >/dev/null

  READY=false
  for _ in $(seq 1 30); do
    if MSYS_NO_PATHCONV=1 docker exec -e PGPASSWORD="$DB_PASSWORD" "$RESTORE_CONTAINER" \
      psql -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" >/dev/null 2>&1; then
      READY=true
      break
    fi
    sleep 1
  done
  [ "$READY" = true ] || { echo "ERRO: banco temporario nao ficou pronto em 30s." >&2; exit 1; }

  echo "[restore-test] Restaurando '$(basename "$RESTORE_TARGET_FILE")'..."
  gunzip -c "$RESTORE_TARGET_FILE" | MSYS_NO_PATHCONV=1 docker exec -i -e PGPASSWORD="$DB_PASSWORD" "$RESTORE_CONTAINER" \
    psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" >/dev/null

  echo "[restore-test] Validando extensoes, tabelas e seeds:"
  MSYS_NO_PATHCONV=1 docker exec -e PGPASSWORD="$DB_PASSWORD" "$RESTORE_CONTAINER" \
    psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" \
    -c "\dx" -c "\dt" -c "SELECT count(*) AS pool_rows FROM ai_providers_pool;"
  echo "[restore-test] Restore em banco limpo concluido com sucesso."
  exit 0
fi

mkdir -p "$DIR"
STAMP="${BACKUP_STAMP:-$(date +%F)}"
FILE="$DIR/ultron_${STAMP}.sql.gz"
TMP_FILE="${FILE}.tmp.$$"

cleanup() {
  rm -f "$TMP_FILE"
}
trap cleanup EXIT

if [ "$DRY_RUN" = true ]; then
  if [ -n "${NEON_DIRECT_URL:-}" ]; then
    echo "[DRY-RUN] Backup validado (Neon URL direta): dir=$DIR, local_only=$LOCAL_ONLY"
  else
    echo "[DRY-RUN] Backup validado (container local): container=$CONTAINER, db=$DB_NAME, dir=$DIR, local_only=$LOCAL_ONLY"
  fi
  exit 0
fi

if [ -n "${NEON_DIRECT_URL:-}" ]; then
  echo "[backup] Gerando dump via URL direta do Neon (pg_dump)..."
  pg_dump --no-owner --no-privileges "$NEON_DIRECT_URL" | gzip -c > "$TMP_FILE"
else
  RUNNING=$(MSYS_NO_PATHCONV=1 docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)
  if [ "$RUNNING" != "true" ]; then
    echo "ERRO: container '$CONTAINER' nao esta em execucao." >&2
    exit 1
  fi

  echo "[backup] Gerando dump de '$DB_NAME' no container '$CONTAINER'..."
  MSYS_NO_PATHCONV=1 docker exec -e PGPASSWORD="$DB_PASSWORD" "$CONTAINER" \
    pg_dump -U "$DB_USER" -d "$DB_NAME" | gzip -c > "$TMP_FILE"
fi

if [ ! -s "$TMP_FILE" ] || ! gzip -t "$TMP_FILE"; then
  echo "ERRO: arquivo de backup vazio ou corrompido." >&2
  exit 1
fi

mv "$TMP_FILE" "$FILE"
BACKUP_SIZE_BYTES=$(wc -c < "$FILE" | tr -d ' ')
echo "[backup] Dump validado: $(basename "$FILE") ($BACKUP_SIZE_BYTES bytes)"

find "$DIR" -maxdepth 1 -name 'ultron_*.sql.gz' -type f -mtime +"$RETENTION_DAYS" -delete

if [ "$LOCAL_ONLY" = false ]; then
  echo "[backup] Enviando copia externa via rclone..."
  rclone copy "$FILE" "$RCLONE_REMOTE"
  echo "[backup] Copia externa via rclone concluida."
  report_backup_to_core "$STAMP" "$(basename "$FILE")" "$BACKUP_SIZE_BYTES" "true" "false" "SUCCESS"
else
  echo "[backup] Modo --local-only ativo: copia rclone ignorada neste diagnostico."
  report_backup_to_core "$STAMP" "$(basename "$FILE")" "$BACKUP_SIZE_BYTES" "false" "false" "LOCAL_ONLY"
fi

# Restore de teste (executar em banco vazio sem init.sql):
#   docker run -d --name ultron-db-restore-test -e POSTGRES_DB=jarvis_ultron -e POSTGRES_USER="$DB_USER" -e POSTGRES_PASSWORD="$DB_PASSWORD" pgvector/pgvector:pg16
#   gunzip -c backups/ultron_AAAA-MM-DD.sql.gz | docker exec -i -e PGPASSWORD="$DB_PASSWORD" ultron-db-restore-test psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d jarvis_ultron
#   docker exec -e PGPASSWORD="$DB_PASSWORD" ultron-db-restore-test psql -U "$DB_USER" -d jarvis_ultron -c "\dx" -c "\dt" -c "SELECT count(*) FROM ai_providers_pool;"
#   docker rm -f ultron-db-restore-test
