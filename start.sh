#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Bid Builder: one-command start for macOS and Linux.
#
#   ./start.sh              start it (installs Docker first if it's missing)
#   ./start.sh stop         stop it
#   ./start.sh reset        delete all data and start fresh
#   ./start.sh --no-docker  skip Docker and use a private copy of Node.js
#
# No questions are asked. The first run creates .env in demo mode (sample
# company, made-up Claude answers, no keys needed). To use real Claude, put
# the company's API key in .env (ANTHROPIC_API_KEY=...) and run it again.
#
# Docker is installed automatically when it's missing. The computer may ask
# for your password once, because installing Docker needs admin rights. If
# Docker can't be installed (no admin rights, or blocked by IT), the script
# uses a private copy of Node.js in ./.runtime instead, so the app still runs.
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

NODE_MAJOR=22
NODE_MIRROR="${NODE_MIRROR:-https://nodejs.org/dist}"   # set this if your company uses an internal mirror
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

say()  { printf '\033[1;36m▸\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m✓\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
have() { command -v "$1" >/dev/null 2>&1; }

MODE="auto"; CMD="start"
for a in "$@"; do case "$a" in
  --docker) MODE="docker" ;; --node|--no-docker) MODE="node" ;;
  stop|reset|start) CMD="$a" ;; -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
  *) die "Unknown option: $a (try --help)" ;; esac; done

PID_FILE="$APP_DIR/data/server.pid"
SUDO=""; [ "$(id -u)" = 0 ] || SUDO="sudo"
DOCKER="docker"

# ── Docker: find it, start it, or install it ─────────────────────────────────
docker_ok() { have docker && $DOCKER info >/dev/null 2>&1 && $DOCKER compose version >/dev/null 2>&1; }
wait_docker() { for _ in $(seq 1 "$1"); do docker_ok && return 0; sleep 2; done; return 1; }

start_docker() {
  case "$(uname -s)" in
    Darwin)
      if [ -d /Applications/Docker.app ]; then say "Starting Docker Desktop…"; open -g -a Docker; wait_docker 90; fi ;;
    Linux)
      have docker || return 1
      if have systemctl; then $SUDO systemctl start docker >/dev/null 2>&1; else $SUDO service docker start >/dev/null 2>&1; fi
      # Freshly installed Docker: this user may not be in the docker group yet, so use sudo.
      if ! docker info >/dev/null 2>&1 && [ -n "$SUDO" ] && $SUDO docker info >/dev/null 2>&1; then DOCKER="$SUDO docker"; fi
      wait_docker 15 ;;
  esac
}

install_docker() {
  if [ -n "$SUDO" ] && ! have sudo; then warn "Installing Docker needs admin rights, and sudo isn't available."; return 1; fi
  have curl || { warn "curl is needed to download Docker."; return 1; }
  case "$(uname -s)" in
    Linux)
      say "Docker isn't installed. Installing it now (you may be asked for your password)…"
      curl -fsSL https://get.docker.com | $SUDO sh || return 1
      $SUDO systemctl enable --now docker >/dev/null 2>&1 || $SUDO service docker start >/dev/null 2>&1
      [ -z "$SUDO" ] || $SUDO usermod -aG docker "$USER" >/dev/null 2>&1
      DOCKER="$SUDO docker"; wait_docker 20 ;;
    Darwin)
      say "Docker isn't installed. Installing Docker Desktop now (you may be asked for your password)…"
      local arch dmg; arch="amd64"; [ "$(uname -m)" = arm64 ] && arch="arm64"
      mkdir -p "$APP_DIR/.runtime"; dmg="$APP_DIR/.runtime/Docker.dmg"
      curl -fL --progress-bar "https://desktop.docker.com/mac/main/$arch/Docker.dmg" -o "$dmg" || return 1
      sudo hdiutil attach -nobrowse -quiet "$dmg" || return 1
      sudo /Volumes/Docker/Docker.app/Contents/MacOS/install --accept-license --user="$USER"; local rc=$?
      sudo hdiutil detach -quiet /Volumes/Docker; rm -f "$dmg"
      [ $rc = 0 ] || return 1
      say "Starting Docker Desktop for the first time (a minute or two)…"
      open -g -a Docker; wait_docker 150 ;;
    *) return 1 ;;
  esac
}

ensure_docker() {
  docker_ok && return 0
  start_docker && return 0
  if ! have docker && ! [ -d /Applications/Docker.app ]; then install_docker && return 0; fi
  return 1
}

# ── stop / reset ─────────────────────────────────────────────────────────────
stop_app() {
  if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then kill "$(cat "$PID_FILE")"; rm -f "$PID_FILE"; ok "Stopped."; fi
  if have docker && $DOCKER compose ps -q 2>/dev/null | grep -q .; then $DOCKER compose down >/dev/null 2>&1 && ok "Stopped (Docker)."; fi
}
if [ "$CMD" = stop ]; then stop_app; exit 0; fi
if [ "$CMD" = reset ]; then
  stop_app; rm -rf data
  have docker && $DOCKER compose down -v >/dev/null 2>&1
  ok "All data deleted. Run ./start.sh to begin again."; exit 0
fi

# ── .env: created automatically, demo mode by default ────────────────────────
rand() { if have openssl; then openssl rand -hex 32; else head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; fi; }
port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
free_port() { local p=3000; while port_busy $p; do p=$((p+1)); done; echo $p; }
setval() { local k="$1" v="$2"; if grep -q "^$k=" .env; then awk -v k="$k" -v v="$v" 'BEGIN{FS=OFS="="} $1==k{$0=k"="v} {print}' .env > .env.tmp && mv .env.tmp .env; else echo "$k=$v" >> .env; fi; }
getval() { grep -E "^$1=" .env | head -1 | cut -d= -f2-; }

if [ ! -f .env ]; then
  cp .env.example .env
  P="$(free_port)"
  setval PORT "$P"; setval APP_URL "http://localhost:$P"; setval OIDC_REDIRECT_URI "http://localhost:$P/auth/callback"
  setval SESSION_SECRET "$(rand)"; setval NODE_ENV development; setval DATABASE_FILE ./data/bidbuilder.db
  setval AUTH_MODE dev; setval CLAUDE_MOCK true; setval CLAUDE_ACCESS_MODE all
  setval ADMIN_EMAILS laura.bennett@northwind.example; setval ADMIN_GROUPS ""
  ok "Created .env in demo mode."
fi
# A Claude API key (in .env, or exported before running) switches demo answers off.
if [ -z "$(getval ANTHROPIC_API_KEY)" ] && [ -n "${ANTHROPIC_API_KEY:-}" ]; then setval ANTHROPIC_API_KEY "$ANTHROPIC_API_KEY"; fi
if [ -n "$(getval ANTHROPIC_API_KEY)" ] && [ "$(getval CLAUDE_MOCK)" = true ]; then setval CLAUDE_MOCK false; ok "Claude API key found: using real Claude."; fi

PORT="$(getval PORT)"; PORT="${PORT:-3000}"
URL="http://localhost:$PORT"
IS_DEMO=0; [ "$(getval CLAUDE_MOCK)" = true ] && IS_DEMO=1

finish() {
  for _ in $(seq 1 90); do curl -fs "$URL/healthz" >/dev/null 2>&1 && break; sleep 1; done
  if ! curl -fs "$URL/healthz" >/dev/null 2>&1; then warn "The app didn't answer at $URL yet. $1"; exit 1; fi
  ok "Bid Builder is running at $URL"
  if [ "$(uname -s)" = Darwin ]; then open "$URL"; elif have xdg-open; then xdg-open "$URL" >/dev/null 2>&1 || true; fi
  if [ "$IS_DEMO" = 1 ]; then
    echo "  Demo mode: pick any person to sign in. Laura Bennett is the admin."
    echo "  For real Claude: add ANTHROPIC_API_KEY=... to .env, then run ./start.sh again."
  fi
}

# ── 1st choice: Docker ───────────────────────────────────────────────────────
if [ "$MODE" != node ]; then
  if ensure_docker; then
    ok "Docker is ready."
    say "Starting Bid Builder in Docker…"
    if ! $DOCKER compose pull -q >/dev/null 2>&1; then say "Building the app image (first time only, a few minutes)…"; fi
    if $DOCKER compose up -d --build; then
      if [ "$IS_DEMO" = 1 ]; then $DOCKER compose exec -T app node scripts/seed.js >/dev/null 2>&1 || true; fi
      finish "See: docker compose logs"
      echo "  Logs: docker compose logs -f     Stop: ./start.sh stop"
      exit 0
    fi
    [ "$MODE" = docker ] && die "Docker couldn't start the app. Run: docker compose logs"
    warn "Docker couldn't build or start the app here (often a network that blocks Docker Hub)."
  fi
  [ "$MODE" = docker ] && die "Docker couldn't be installed or started. Start Docker yourself, or run ./start.sh --no-docker"
  warn "Using a private copy of Node.js instead."
fi

# ── 2nd choice: a private copy of Node.js (no admin rights needed) ───────────
NODE_BIN=""
if have node && [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 20 ]; then NODE_BIN="$(command -v node)"; fi
[ -z "$NODE_BIN" ] && [ -x .runtime/node/bin/node ] && NODE_BIN="$APP_DIR/.runtime/node/bin/node"
if [ -z "$NODE_BIN" ]; then
  case "$(uname -s)" in Darwin) OS=darwin ;; Linux) OS=linux ;; *) die "Unsupported system: $(uname -s). On Windows, double-click start.cmd." ;; esac
  case "$(uname -m)" in x86_64|amd64) ARCH=x64 ;; arm64|aarch64) ARCH=arm64 ;; *) die "Unsupported processor: $(uname -m)" ;; esac
  have curl || die "curl is needed to download Node.js."
  say "Downloading a private copy of Node.js $NODE_MAJOR into .runtime/ (about 30 MB, one time)…"
  SUMS="$(curl -fsSL "$NODE_MIRROR/latest-v$NODE_MAJOR.x/SHASUMS256.txt")" || die "Couldn't reach $NODE_MIRROR. If your network blocks it, set NODE_MIRROR to an internal mirror."
  FILE="$(printf '%s\n' "$SUMS" | awk '{print $2}' | grep -E "^node-v[0-9.]+-$OS-$ARCH\.tar\.gz$" | head -1)"
  [ -n "$FILE" ] || die "No Node.js download found for $OS-$ARCH."
  WANT="$(printf '%s\n' "$SUMS" | awk -v f="$FILE" '$2==f{print $1}')"
  mkdir -p .runtime; TMP=".runtime/$FILE"
  curl -fL --progress-bar "$NODE_MIRROR/latest-v$NODE_MAJOR.x/$FILE" -o "$TMP" || die "Download failed."
  GOT="$( { have sha256sum && sha256sum "$TMP"; } || shasum -a 256 "$TMP")"; GOT="${GOT%% *}"
  [ "$GOT" = "$WANT" ] || { rm -f "$TMP"; die "The download didn't match its checksum. Try again."; }
  rm -rf .runtime/node && mkdir -p .runtime/node && tar -xzf "$TMP" -C .runtime/node --strip-components=1 && rm -f "$TMP"
  NODE_BIN="$APP_DIR/.runtime/node/bin/node"
  ok "Node.js $("$NODE_BIN" -v) ready."
fi
export PATH="$(dirname "$NODE_BIN"):$PATH"

if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  say "Installing the app's packages (first time only)…"
  npm ci --omit=dev --no-audit --no-fund --loglevel=error || die "Package install failed. npm needs to reach registry.npmjs.org."
fi

if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then ok "Already running."; finish ""; exit 0; fi
mkdir -p data
if [ "$IS_DEMO" = 1 ] && [ ! -s "$(getval DATABASE_FILE | sed 's#^\./##')" ]; then node scripts/seed.js >/dev/null && ok "Loaded the sample company."; fi
say "Starting Bid Builder…"
nohup node server/index.js >> data/server.log 2>&1 &
echo $! > "$PID_FILE"
sleep 1
kill -0 "$(cat "$PID_FILE")" 2>/dev/null || { tail -20 data/server.log; die "The app stopped right away. The lines above say why."; }
finish "See data/server.log"
echo "  Logs: data/server.log     Stop: ./start.sh stop"
