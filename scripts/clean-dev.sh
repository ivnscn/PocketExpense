#!/usr/bin/env bash
set -euo pipefail

# Script di pulizia per l'ambiente di sviluppo locale di PocketExpense.
# NON usare su server di produzione: con --db elimina il database locale pb_data/.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

if [[ ! -f "${ROOT_DIR}/docker-compose.yml" || ! -f "${ROOT_DIR}/frontend/package.json" ]]; then
  echo "Errore: directory root del progetto non valida (${ROOT_DIR})." >&2
  exit 1
fi

CLEAN_DEPS=false
CLEAN_DB=false
CLEAN_DOCKER=false
DRY_RUN=false
AUTO_YES=false

usage() {
  cat <<'EOF'
Uso: ./scripts/clean-dev.sh [opzioni]

Pulizia predefinita (senza opzioni):
  - Svuota pb_public/ (preserva .gitkeep)
  - Rimuove frontend/dist/, cache Vite (.vite) e *.tsbuildinfo
  - Rimuove i file .DS_Store nel repository

Opzioni aggiuntive:
  --deps       Rimuove anche frontend/node_modules/
  --db         Rimuove anche pb_data/ (database SQLite e file di test locali)
  --docker     Esegue 'docker compose down' e pulisce immagini dangling + build cache
  --all        Equivale a --deps --db --docker
  --dry-run    Mostra cosa verrebbe eliminato senza cancellare nulla
  -y, --yes    Salta la richiesta di conferma per --db / --all
  -h, --help   Mostra questo messaggio

Esempi:
  ./scripts/clean-dev.sh                 # Pulisce solo build e cache leggere
  ./scripts/clean-dev.sh --dry-run --all # Simula la pulizia completa
  ./scripts/clean-dev.sh --deps --docker # Pulisce build, node_modules e cache Docker
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --deps) CLEAN_DEPS=true ;;
    --db) CLEAN_DB=true ;;
    --docker) CLEAN_DOCKER=true ;;
    --all)
      CLEAN_DEPS=true
      CLEAN_DB=true
      CLEAN_DOCKER=true
      ;;
    --dry-run) DRY_RUN=true ;;
    -y|--yes) AUTO_YES=true ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Opzione non riconosciuta: $1" >&2
      usage
      exit 1
      ;;
  esac
  shift
done

run_cmd() {
  if $DRY_RUN; then
    echo "[dry-run] $*"
  else
    "$@"
  fi
}

remove_path() {
  local target="$1"
  if [[ -e "${target}" || -L "${target}" ]]; then
    echo "-> Rimozione: ${target#"${ROOT_DIR}/"}"
    run_cmd rm -rf "${target}"
  fi
}

if $CLEAN_DB && ! $DRY_RUN && ! $AUTO_YES; then
  read -r -p "Attenzione: --db eliminerà tutto pb_data/ (dati locali di test). Continuare? [y/N] " reply
  if [[ ! "${reply}" =~ ^[YySs]$ ]]; then
    echo "Pulizia annullata."
    exit 0
  fi
fi

echo "Pulizia ambiente di sviluppo in: ${ROOT_DIR}"

# 1. Pulizia pb_public/ (preserva eventuale .gitkeep)
if [[ -d "${ROOT_DIR}/pb_public" ]]; then
  while IFS= read -r -d '' entry; do
    remove_path "${entry}"
  done < <(find "${ROOT_DIR}/pb_public" -mindepth 1 -maxdepth 1 ! -name '.gitkeep' -print0)
fi

# 2. Artefatti di build e cache frontend
remove_path "${ROOT_DIR}/frontend/dist"
remove_path "${ROOT_DIR}/frontend/node_modules/.vite"
remove_path "${ROOT_DIR}/frontend/.vite"
while IFS= read -r -d '' tsinfo; do
  remove_path "${tsinfo}"
done < <(find "${ROOT_DIR}/frontend" -maxdepth 2 -name '*.tsbuildinfo' -print0)

# 3. File di sistema macOS (.DS_Store)
while IFS= read -r -d '' dsfile; do
  remove_path "${dsfile}"
done < <(find "${ROOT_DIR}" -path "${ROOT_DIR}/.git" -prune -o -name '.DS_Store' -print0)

# 4. Dipendenze npm (--deps)
if $CLEAN_DEPS; then
  remove_path "${ROOT_DIR}/frontend/node_modules"
fi

# 5. Database locale di sviluppo (--db)
if $CLEAN_DB; then
  if pgrep -f "${ROOT_DIR}.*pocketbase|pocketbase serve" >/dev/null 2>&1; then
    echo "Avviso: sembra esserci un processo PocketBase locale attivo; fermalo prima se pb_data risulta bloccato."
  fi
  remove_path "${ROOT_DIR}/pb_data"
fi

# 6. Container e cache Docker locali (--docker)
if $CLEAN_DOCKER; then
  if command -v docker >/dev/null 2>&1; then
    echo "-> Arresto container Compose e pulizia cache Docker locale..."
    run_cmd docker compose -f "${ROOT_DIR}/docker-compose.yml" down --remove-orphans
    run_cmd docker image prune -f
    run_cmd docker builder prune -f
  else
    echo "Avviso: comando 'docker' non trovato, salto la pulizia Docker."
  fi
fi

echo "Pulizia completata."
