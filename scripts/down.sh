#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT=$(cd "$(dirname "$0")/.." && pwd -P)
cd "$REPO_ROOT"

RUNTIME_FILE="$REPO_ROOT/.balcao/runtime.json"

if [ -f "$RUNTIME_FILE" ]; then
  read_field() {
    node -e "const fs=require('fs');const d=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));console.log(d[process.argv[2]]||'');" "$RUNTIME_FILE" "$1"
  }

  COMPOSE_PROJECT=$(read_field composeProject)
  API_PID=$(read_field apiPid)
  WORKER_PID=$(read_field workerPid)
  WEB_PID=$(read_field webPid)

  for pid in "$WEB_PID" "$WORKER_PID" "$API_PID"; do
    if [ -n "$pid" ] && [ "$pid" != "0" ]; then
      node "$REPO_ROOT/scripts/lib/proc.mjs" stop "$pid" || true
    fi
  done

  if [ -n "$COMPOSE_PROJECT" ]; then
    docker compose -p "$COMPOSE_PROJECT" down --remove-orphans
  fi

  rm -f "$RUNTIME_FILE"
  echo "Balcão derrubado (${COMPOSE_PROJECT})."
else
  INSTANCE_ID=$(node -e "const fs=require('fs'),c=require('crypto');console.log('balcao_'+c.createHash('sha256').update(fs.realpathSync(process.argv[1])).digest('hex').slice(0,8))" "$REPO_ROOT")
  docker compose -p "$INSTANCE_ID" down --remove-orphans >/dev/null 2>&1 || true
  echo "Nenhuma instância em execução encontrada para esta cópia (${INSTANCE_ID})."
fi
