#!/usr/bin/env bash
# scripts/deploy-oracle.sh
# Executar no Git Bash ou WSL (Oracle ou Plano B1) a partir da raiz do projeto.
set -euo pipefail

cd "$(dirname "$0")/.."

MODE="oracle"
ENV_FILE=".env"
DRY_RUN=false
SKIP_SETUP_B1=false

usage() {
  cat <<'EOF'
Uso: ./scripts/deploy-oracle.sh [--oracle | --b1] [--env-file ARQUIVO] [--dry-run] [--skip-setup-b1]
  --oracle         Deploy remoto na Oracle Cloud via Tailscale SSH (padrao, Template 11.12)
  --b1             Subida local no Plano B1 (docker-compose.cloud.yml + docker-compose.pc.yml)
  --env-file PATH  Arquivo .env a validar (padrao: .env)
  --dry-run        Executa apenas preflight e mostra passos sem alterar containers ou VM
  --skip-setup-b1  No modo --b1, nao invoca scripts/setup-b1.ps1 ao final
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --oracle) MODE="oracle"; shift ;;
    --b1) MODE="b1"; shift ;;
    --env-file)
      [ "$#" -ge 2 ] || { echo "ERRO: --env-file exige um caminho." >&2; exit 2; }
      ENV_FILE="$2"; shift 2 ;;
    --dry-run) DRY_RUN=true; shift ;;
    --skip-setup-b1) SKIP_SETUP_B1=true; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "ERRO: argumento desconhecido: $1" >&2; usage >&2; exit 2 ;;
  esac
done

# Le variavel de arquivo .env sem expandir '$' (protege hashes bcrypt com '$' ou '$$') e sem exportar segredos.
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

is_placeholder_or_empty() {
  local val="$1"
  case "$val" in
    ""|"troque-esta-senha-simples-sem-aspas"|"gerar-com-openssl-rand-hex-32"|"hash-bcrypt-da-sua-senha"|"mesma-chave-do-nucleo"|"changeme"|"100.x.x.x"|"seu-subdominio.duckdns.org")
      return 0 ;;
    *)
      return 1 ;;
  esac
}

require_real_var() {
  local key="$1"
  local val="$2"
  if is_placeholder_or_empty "$val"; then
    echo "ERRO: variavel '$key' ausente ou com valor placeholder em '$ENV_FILE'." >&2
    return 1
  fi
}

[ -f "$ENV_FILE" ] || { echo "ERRO: arquivo '$ENV_FILE' nao encontrado." >&2; exit 1; }
[ -f "docker-compose.cloud.yml" ] || { echo "ERRO: docker-compose.cloud.yml nao encontrado na raiz." >&2; exit 1; }
[ -f "scripts/backup.sh" ] || { echo "ERRO: scripts/backup.sh nao encontrado." >&2; exit 1; }

DB_USER=$(read_env_var "$ENV_FILE" "DB_USER")
DB_PASSWORD=$(read_env_var "$ENV_FILE" "DB_PASSWORD")
JWT_SECRET=$(read_env_var "$ENV_FILE" "JWT_SECRET")
HUD_ADMIN_USER=$(read_env_var "$ENV_FILE" "HUD_ADMIN_USER")
HUD_ADMIN_PASSWORD_HASH=$(read_env_var "$ENV_FILE" "HUD_ADMIN_PASSWORD_HASH")
WORKER_API_KEY=$(read_env_var "$ENV_FILE" "WORKER_API_KEY")
TAILSCALE_ORACLE_IP=$(read_env_var "$ENV_FILE" "TAILSCALE_ORACLE_IP")
TAILSCALE_PC_IP=$(read_env_var "$ENV_FILE" "TAILSCALE_PC_IP")
DOMAIN=$(read_env_var "$ENV_FILE" "DOMAIN")

if [ "$DRY_RUN" = false ]; then
  require_real_var "DB_USER" "$DB_USER"
  require_real_var "DB_PASSWORD" "$DB_PASSWORD"
  require_real_var "JWT_SECRET" "$JWT_SECRET"
  require_real_var "HUD_ADMIN_USER" "$HUD_ADMIN_USER"
  require_real_var "HUD_ADMIN_PASSWORD_HASH" "$HUD_ADMIN_PASSWORD_HASH"
  require_real_var "WORKER_API_KEY" "$WORKER_API_KEY"
fi

if [ "$MODE" = "b1" ]; then
  [ -f "docker-compose.pc.yml" ] || { echo "ERRO: docker-compose.pc.yml nao encontrado." >&2; exit 1; }
  echo "[B1 1/3] Validando stack Plano B1 (docker-compose.cloud.yml + docker-compose.pc.yml)..."
  docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file "$ENV_FILE" config --services >/dev/null

  if [ "$DRY_RUN" = true ]; then
    echo "[DRY-RUN] Preflight Plano B1 concluido com sucesso."
    exit 0
  fi

  echo "[B1 2/3] Subindo containers no Plano B1 (sem Caddy)..."
  docker compose -f docker-compose.cloud.yml -f docker-compose.pc.yml --env-file "$ENV_FILE" up -d --build

  echo "[B1 3/3] Aguardando healthcheck do nucleo em 127.0.0.1:8080/api/health..."
  HEALTH_OK=false
  for _ in $(seq 1 30); do
    if command -v curl >/dev/null 2>&1; then
      if curl -fsS "http://127.0.0.1:8080/api/health" >/dev/null 2>&1; then
        HEALTH_OK=true
        break
      fi
    elif command -v powershell.exe >/dev/null 2>&1; then
      if powershell.exe -NoProfile -Command "try { \$r = Invoke-WebRequest -Uri 'http://127.0.0.1:8080/api/health' -UseBasicParsing -TimeoutSec 2; if (\$r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >/dev/null 2>&1; then
        HEALTH_OK=true
        break
      fi
    fi
    sleep 2
  done

  [ "$HEALTH_OK" = true ] || { echo "ERRO: nucleo nao respondeu 200 em http://127.0.0.1:8080/api/health dentro de 60s." >&2; exit 1; }
  echo "[B1] Nucleo saudavel em 127.0.0.1:8080."

  if [ "$SKIP_SETUP_B1" = false ] && command -v powershell.exe >/dev/null 2>&1; then
    echo "[B1] Aplicando Tailscale Funnel (bloqueando /api/internal/*) e tarefa UltronBackup..."
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "scripts/setup-b1.ps1"
  else
    echo "[B1] Proximo passo no Windows PowerShell: powershell -ExecutionPolicy Bypass -File scripts/setup-b1.ps1"
  fi
  exit 0
fi

# ---- Modo Oracle Cloud (Template 11.12 + preflight e transferencia limpa) ----
SSH_KEY="${SSH_KEY:-$HOME/.ssh/oracle_ultron.key}"
if is_placeholder_or_empty "$TAILSCALE_ORACLE_IP"; then
  echo "ERRO: TAILSCALE_ORACLE_IP nao configurado (Plano B1 ativo / Oracle pendente)." >&2
  echo "Dica: para subir no PC local (Plano B1), execute: ./scripts/deploy-oracle.sh --b1" >&2
  exit 1
fi
require_real_var "TAILSCALE_PC_IP" "$TAILSCALE_PC_IP"
require_real_var "DOMAIN" "$DOMAIN"

if [ ! -f "$SSH_KEY" ]; then
  echo "ERRO: chave SSH nao encontrada em '$SSH_KEY'." >&2
  exit 1
fi

TARGET="ubuntu@${TAILSCALE_ORACLE_IP}"

run_ssh() {
  ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$TARGET" "$@"
}

if [ "$DRY_RUN" = true ]; then
  echo "[DRY-RUN] Preflight Oracle concluido: Caddyfile, docker-compose.cloud.yml, prompts, scripts e 01-cloud-core prontos."
  exit 0
fi

echo "[1/4] Enviando arquivos para VM Oracle (excluindo artefatos locais target/.venv/backups)..."
run_ssh "mkdir -p ~/ultron ~/ultron/backups"
scp -i "$SSH_KEY" docker-compose.cloud.yml Caddyfile "$TARGET:~/ultron/"
scp -i "$SSH_KEY" "$ENV_FILE" "$TARGET:~/ultron/.env"
tar -cf - \
  --exclude='01-cloud-core/target' \
  --exclude='**/.venv' \
  --exclude='**/__pycache__' \
  --exclude='backups' \
  --exclude='*.log' \
  --exclude='.env' \
  --exclude='.env.*' \
  prompts scripts 01-cloud-core | run_ssh "tar -xf - -C ~/ultron"
run_ssh "chmod 600 ~/ultron/.env && chmod +x ~/ultron/scripts/backup.sh ~/ultron/scripts/deploy-oracle.sh"

echo "[2/4] Subindo containers na Oracle..."
run_ssh "cd ~/ultron && docker compose -f docker-compose.cloud.yml up -d --build"

echo "[3/4] Agendando backup diario (03:00 no horario da VM)..."
run_ssh "(crontab -l 2>/dev/null | grep -v 'ultron/scripts/backup.sh'; \
  echo '0 3 * * * /home/ubuntu/ultron/scripts/backup.sh >> /home/ubuntu/ultron/backup.log 2>&1') \
  | crontab -"

echo "[4/4] Estado dos containers:"
run_ssh "docker compose -f ~/ultron/docker-compose.cloud.yml ps"
echo "Deploy Oracle concluido."
echo "Lembretes pos-migracao: abrir portas 80/443 na Security List OCI e iptables/ufw, reaplicar scripts/setup-local.ps1 -BindHost <TAILSCALE_PC_IP> no Windows e validar bloqueio de /api/internal/* na borda publica."
