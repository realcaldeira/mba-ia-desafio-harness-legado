#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT=$(cd "$(dirname "$0")/.." && pwd -P)
cd "$REPO_ROOT"

git config core.hooksPath .githooks

ensure_deps() {
  local dir="$1"
  local label="$2"
  local lockfile="$dir/package-lock.json"
  local stamp="$REPO_ROOT/.balcao/.deps-${label}.sha256"

  mkdir -p "$REPO_ROOT/.balcao"

  if [ -f "$lockfile" ]; then
    local current_hash
    current_hash=$(node -e "const fs=require('fs'),c=require('crypto');console.log(c.createHash('sha256').update(fs.readFileSync(process.argv[1])).digest('hex'))" "$lockfile")
    if [ ! -d "$dir/node_modules" ] || [ ! -f "$stamp" ] || [ "$(cat "$stamp")" != "$current_hash" ]; then
      echo "Instalando dependências em $label (npm ci)..."
      (cd "$dir" && npm ci --no-audit --no-fund)
      printf '%s' "$current_hash" > "$stamp"
    fi
  elif [ -f "$dir/package.json" ] && [ ! -d "$dir/node_modules" ]; then
    echo "Instalando dependências em $label..."
    (cd "$dir" && npm install --no-audit --no-fund)
  fi
}

ensure_deps "$REPO_ROOT" "root"
ensure_deps "$REPO_ROOT/api" "api"
ensure_deps "$REPO_ROOT/web" "web"

if [ ! -d "$REPO_ROOT/api/node_modules/.prisma/client" ]; then
  echo "Gerando Prisma Client..."
  (cd "$REPO_ROOT/api" && npx prisma generate)
fi

RUNTIME_JSON=$(node "$REPO_ROOT/scripts/lib/env-utils.mjs" prepare "$REPO_ROOT")

read_field() {
  node -e "const data = JSON.parse(process.argv[1]); console.log(data[process.argv[2]]);" "$RUNTIME_JSON" "$1"
}

COMPOSE_PROJECT=$(read_field composeProject)
DB_NAME=$(read_field dbName)
UPLOAD_DIR=$(read_field uploadDir)
LOG_DIR=$(read_field logDir)
PG_PORT=$(read_field pgPort)
API_PORT=$(read_field apiPort)
WEB_PORT=$(read_field webPort)
API_PID=$(read_field apiPid)
WORKER_PID=$(read_field workerPid)
WEB_PID=$(read_field webPid)
RESTART_API=$(read_field restartApi)
RESTART_WORKER=$(read_field restartWorker)
RESTART_WEB=$(read_field restartWeb)

DATABASE_URL="postgresql://balcao:balcao@127.0.0.1:${PG_PORT}/${DB_NAME}"
DATABASE_URL_TEST="postgresql://balcao:balcao@127.0.0.1:${PG_PORT}/${DB_NAME}_test"

cat > "$REPO_ROOT/api/.env" <<EOF
DATABASE_URL=${DATABASE_URL}
DATABASE_URL_TEST=${DATABASE_URL_TEST}
JWT_SECRET=dev-secret
AI_MODE=fake
OPENAI_API_KEY=
UPLOAD_DIR=${UPLOAD_DIR}
PORT=${API_PORT}
CORS_ORIGIN=http://localhost:${WEB_PORT},http://127.0.0.1:${WEB_PORT}
TRIAGE_INTERVAL_MS=2000
EOF

cat > "$REPO_ROOT/web/.env.local" <<EOF
VITE_API_URL=http://localhost:${API_PORT}
VITE_PORT=${WEB_PORT}
EOF

echo "Subindo Postgres isolado (${COMPOSE_PROJECT}, porta ${PG_PORT}, banco ${DB_NAME})..."
PG_PORT="$PG_PORT" POSTGRES_DB="$DB_NAME" docker compose -p "$COMPOSE_PROJECT" up -d

# Prontidão por TCP (-h 127.0.0.1), não pelo socket: num volume novo a imagem do Postgres sobe
# primeiro um servidor temporário só no socket para criar o banco, derruba e sobe o definitivo.
# Pelo socket a checagem passava no temporário e a migration caía na reinicialização.
pg_pronto() {
  PG_PORT="$PG_PORT" POSTGRES_DB="$DB_NAME" docker compose -p "$COMPOSE_PROJECT" exec -T db \
    pg_isready -h 127.0.0.1 -U balcao -d "$DB_NAME" >/dev/null 2>&1
}

PG_OK=0
for _ in $(seq 1 120); do
  if pg_pronto; then
    PG_OK=1
    break
  fi
  sleep 0.5
done

if [ "$PG_OK" -ne 1 ] || ! pg_pronto; then
  echo "Erro: Postgres não ficou pronto a tempo." >&2
  exit 1
fi

echo "Aplicando migrations e seed..."
(cd "$REPO_ROOT/api" && npx prisma migrate deploy >/dev/null && npm run seed)

if [ "$RESTART_API" = "true" ] && [ "$API_PID" -ne 0 ]; then
  node "$REPO_ROOT/scripts/lib/proc.mjs" stop "$API_PID" || true
  API_PID=0
fi

if [ "$RESTART_WORKER" = "true" ] && [ "$WORKER_PID" -ne 0 ]; then
  node "$REPO_ROOT/scripts/lib/proc.mjs" stop "$WORKER_PID" || true
  WORKER_PID=0
fi

if [ "$RESTART_WEB" = "true" ] && [ "$WEB_PID" -ne 0 ]; then
  node "$REPO_ROOT/scripts/lib/proc.mjs" stop "$WEB_PID" || true
  WEB_PID=0
fi

if [ "$API_PID" -eq 0 ] || ! node "$REPO_ROOT/scripts/lib/proc.mjs" alive "$API_PID"; then
  API_PID=$(node "$REPO_ROOT/scripts/lib/proc.mjs" start "$REPO_ROOT/api" "$LOG_DIR/api.log" npm run start)
fi

if [ "$WORKER_PID" -eq 0 ] || ! node "$REPO_ROOT/scripts/lib/proc.mjs" alive "$WORKER_PID"; then
  WORKER_PID=$(node "$REPO_ROOT/scripts/lib/proc.mjs" start "$REPO_ROOT/api" "$LOG_DIR/worker.log" npm run worker)
fi

if [ "$WEB_PID" -eq 0 ] || ! node "$REPO_ROOT/scripts/lib/proc.mjs" alive "$WEB_PID"; then
  WEB_PID=$(VITE_PORT="$WEB_PORT" node "$REPO_ROOT/scripts/lib/proc.mjs" start "$REPO_ROOT/web" "$LOG_DIR/web.log" ./node_modules/.bin/vite --host localhost --port "$WEB_PORT")
fi

node "$REPO_ROOT/scripts/lib/env-utils.mjs" update-pids "$REPO_ROOT" "$API_PID" "$WORKER_PID" "$WEB_PID"

wait_http() {
  local url="$1"
  local label="$2"
  local log="$3"
  for _ in $(seq 1 40); do
    if node -e "fetch(process.argv[1]).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" "$url"; then
      return 0
    fi
    sleep 0.5
  done
  echo "Erro: $label não respondeu em $url. Últimas linhas do log:" >&2
  tail -n 30 "$log" >&2 || true
  return 1
}

wait_http "http://127.0.0.1:${API_PORT}/api/health" "API" "$LOG_DIR/api.log"
wait_http "http://localhost:${WEB_PORT}" "Front" "$LOG_DIR/web.log"

sleep 0.5
if ! node "$REPO_ROOT/scripts/lib/proc.mjs" alive "$WORKER_PID"; then
  echo "Erro: worker de triagem encerrou inesperadamente. Log:" >&2
  tail -n 30 "$LOG_DIR/worker.log" >&2 || true
  exit 1
fi

echo
echo "Balcão no ar!"
echo "  API:    http://localhost:${API_PORT}"
echo "  Front:  http://localhost:${WEB_PORT}"
echo "  Banco:  postgresql://balcao:balcao@localhost:${PG_PORT}/${DB_NAME}"
echo "  Anexos: ${UPLOAD_DIR}"
