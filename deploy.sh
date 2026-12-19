#!/usr/bin/env bash
set -Eeuo pipefail

# ==============================================================================
# SELVIX AI BUILDER - Safe VPS Deployment Script (Ubuntu + systemd + Bun)
# ==============================================================================
# Guarantees:
#   - NEVER deletes or overwrites your .env file
#   - NEVER touches PostgreSQL / database records, users, projects, or user data
#   - NEVER runs destructive git commands (no git reset --hard / git clean)
#   - Backs up .env and previous build artifacts (dist/, server.cjs) first
#   - Restores previous build artifacts if the new build fails
#   - Restarts selvix.service and verifies /api/health
#
# Usage (from anywhere on the VPS):
#   bash /home/ubuntu/selvix/deploy.sh
#
# Optional overrides:
#   DEPLOY_BRANCH=main bash /home/ubuntu/selvix/deploy.sh
#   FORCE_INSTALL=1 bash /home/ubuntu/selvix/deploy.sh
#   ALLOW_LOCKFILE_UPDATE=1 bash /home/ubuntu/selvix/deploy.sh
# ==============================================================================

APP_DIR="${APP_DIR:-/home/ubuntu/selvix}"
SERVICE_NAME="${SERVICE_NAME:-selvix.service}"
DOMAIN="${DOMAIN:-builder.selvixtech.online}"
BACKUP_ROOT="${BACKUP_ROOT:-$HOME/selvix-backups}"
KEEP_BACKUPS="${KEEP_BACKUPS:-5}"
HEALTH_RETRIES="${HEALTH_RETRIES:-15}"
HEALTH_DELAY="${HEALTH_DELAY:-2}"
FORCE_INSTALL="${FORCE_INSTALL:-0}"
ALLOW_LOCKFILE_UPDATE="${ALLOW_LOCKFILE_UPDATE:-0}"

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="$BACKUP_ROOT/$TIMESTAMP"
ENV_BACKUP=""
ENV_SHA_BEFORE=""
BUILD_RESTORE_NEEDED=0

log()  { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
warn() { printf '\n[WARNING] %s\n' "$*" >&2; }
fail() { printf '\n[ERROR] %s\n' "$*" >&2; exit 1; }

sha256_file() {
  local target="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$target" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$target" | awk '{print $1}'
  else
    printf 'unavailable'
  fi
}

read_env_port() {
  local env_file="$1"
  local port_val=""
  if [[ -f "$env_file" ]]; then
    port_val="$(grep -E '^[[:space:]]*PORT=' "$env_file" | tail -n 1 | cut -d'=' -f2- | tr -d '[:space:]"'"'" || true)"
  fi
  if [[ "$port_val" =~ ^[0-9]+$ ]]; then
    printf '%s' "$port_val"
  else
    printf '3000'
  fi
}

restore_build_artifacts() {
  if [[ "$BUILD_RESTORE_NEEDED" -ne 1 ]]; then
    return 0
  fi
  warn "Build failed — restoring previous dist/ and server.cjs from backup (database and .env untouched)."
  if [[ -d "$BACKUP_DIR/dist" ]]; then
    rm -rf "$APP_DIR/dist"
    cp -a "$BACKUP_DIR/dist" "$APP_DIR/dist"
  fi
  if [[ -f "$BACKUP_DIR/server.cjs" ]]; then
    cp -a "$BACKUP_DIR/server.cjs" "$APP_DIR/server.cjs"
  fi
  BUILD_RESTORE_NEEDED=0
}

verify_or_restore_env() {
  if [[ -z "$ENV_BACKUP" || ! -f "$ENV_BACKUP" ]]; then
    return 0
  fi
  if [[ ! -f "$APP_DIR/.env" ]]; then
    warn ".env disappeared unexpectedly — restoring from backup!"
    cp -p "$ENV_BACKUP" "$APP_DIR/.env"
    chmod 600 "$APP_DIR/.env" 2>/dev/null || true
    return 0
  fi
  if [[ "$ENV_SHA_BEFORE" != "unavailable" ]]; then
    local env_sha_after
    env_sha_after="$(sha256_file "$APP_DIR/.env")"
    if [[ "$env_sha_after" != "$ENV_SHA_BEFORE" ]]; then
      warn ".env checksum changed during git pull — restoring original .env from backup!"
      cp -p "$ENV_BACKUP" "$APP_DIR/.env"
      chmod 600 "$APP_DIR/.env" 2>/dev/null || true
    fi
  fi
}

cleanup_on_error() {
  local exit_code=$?
  if [[ $exit_code -ne 0 ]]; then
    restore_build_artifacts
    verify_or_restore_env
    printf '\n================================================================\n' >&2
    printf 'DEPLOYMENT STOPPED (exit code %s)\n' "$exit_code" >&2
    printf 'Production data, PostgreSQL records, users, and .env were NOT deleted.\n' >&2
    if [[ -d "$BACKUP_DIR" ]]; then
      printf 'Backup saved at: %s\n' "$BACKUP_DIR" >&2
    fi
    printf 'Check logs with: sudo journalctl -u %s -n 50 --no-pager\n' "$SERVICE_NAME" >&2
    printf '================================================================\n' >&2
  fi
}
trap cleanup_on_error EXIT

# ------------------------------------------------------------------------------
# 1. Pre-flight checks
# ------------------------------------------------------------------------------
log "1/7 Running pre-flight checks..."

[[ -d "$APP_DIR" ]] || fail "Project directory not found: $APP_DIR"
cd "$APP_DIR"

command -v git >/dev/null 2>&1 || fail "git is not installed on this VPS."
command -v curl >/dev/null 2>&1 || fail "curl is not installed on this VPS."
command -v systemctl >/dev/null 2>&1 || fail "systemctl is not available on this VPS."

BUN_BIN=""
if command -v bun >/dev/null 2>&1; then
  BUN_BIN="$(command -v bun)"
elif [[ -x "$HOME/.bun/bin/bun" ]]; then
  BUN_BIN="$HOME/.bun/bin/bun"
elif [[ -x "/usr/local/bin/bun" ]]; then
  BUN_BIN="/usr/local/bin/bun"
fi
[[ -n "$BUN_BIN" ]] || fail "Bun runtime was not found. Install or add ~/.bun/bin to PATH and retry."
log "Using Bun: $BUN_BIN ($("$BUN_BIN" --version))"

[[ -d ".git" ]] || fail "$APP_DIR is not a Git repository (.git folder missing)."
git remote get-url origin >/dev/null 2>&1 || fail "Git remote 'origin' is not configured."

BRANCH="${DEPLOY_BRANCH:-$(git rev-parse --abbrev-ref HEAD)}"
[[ -n "$BRANCH" && "$BRANCH" != "HEAD" ]] || fail "Git is in detached HEAD state. Set DEPLOY_BRANCH=<branch-name> or checkout your branch first."

log "Detected branch: $BRANCH"
log "Remote origin: $(git remote get-url origin)"

# Refuse to continue if tracked files have uncommitted edits (never discard user edits)
if ! git diff --quiet || ! git diff --cached --quiet; then
  git status --short >&2
  fail "Uncommitted changes detected in tracked files above. Commit or stash them before deploying."
fi

# Warn if .env is accidentally tracked in Git
if [[ -f ".env" ]] && git ls-files --error-unmatch ".env" >/dev/null 2>&1; then
  warn ".env is tracked in Git! We will protect and restore it if needed, but you should untrack .env (git rm --cached .env) separately."
fi

# ------------------------------------------------------------------------------
# 2. Backup .env and current build artifacts (outside the Git repo)
# ------------------------------------------------------------------------------
log "2/7 Creating safety backup at $BACKUP_DIR..."
(
  umask 077
  mkdir -p "$BACKUP_DIR"
)

PREV_COMMIT="$(git rev-parse HEAD)"
printf 'timestamp=%s\nbranch=%s\nprev_commit=%s\nservice=%s\ndomain=%s\n' \
  "$TIMESTAMP" "$BRANCH" "$PREV_COMMIT" "$SERVICE_NAME" "$DOMAIN" > "$BACKUP_DIR/deploy-meta.txt"

if [[ -f ".env" ]]; then
  ENV_BACKUP="$BACKUP_DIR/.env.backup"
  cp -p ".env" "$ENV_BACKUP"
  chmod 600 "$ENV_BACKUP" 2>/dev/null || true
  ENV_SHA_BEFORE="$(sha256_file ".env")"
  log "Backed up .env securely (permissions 600, contents never printed)."
else
  warn "No .env file found at $APP_DIR/.env (continuing without modifying environment)."
fi

if [[ -d "dist" ]]; then
  cp -a "dist" "$BACKUP_DIR/dist"
fi
if [[ -f "server.cjs" ]]; then
  cp -a "server.cjs" "$BACKUP_DIR/server.cjs"
fi

# ------------------------------------------------------------------------------
# 3. Pull latest code from GitHub (fast-forward only)
# ------------------------------------------------------------------------------
log "3/7 Pulling latest code from origin/$BRANCH..."
git fetch --prune origin "$BRANCH" || fail "git fetch failed. Check GitHub access/credentials/branch name ($BRANCH)."
git pull --ff-only origin "$BRANCH" || fail "git pull --ff-only failed (branches diverged or conflict). No production data was changed."

verify_or_restore_env

NEW_COMMIT="$(git rev-parse HEAD)"
if [[ "$PREV_COMMIT" == "$NEW_COMMIT" ]]; then
  log "Code is already up to date at commit ${NEW_COMMIT:0:8}."
else
  log "Updated code: ${PREV_COMMIT:0:8} -> ${NEW_COMMIT:0:8}"
fi

# ------------------------------------------------------------------------------
# 4. Install dependencies with Bun when needed
# ------------------------------------------------------------------------------
log "4/7 Checking dependencies..."
NEEDS_INSTALL=0
if [[ "$FORCE_INSTALL" == "1" || ! -d "node_modules" ]]; then
  NEEDS_INSTALL=1
elif [[ "$PREV_COMMIT" != "$NEW_COMMIT" ]]; then
  if git diff --name-only "$PREV_COMMIT" "$NEW_COMMIT" | grep -Eq '^(package\.json|bun\.lock|bun\.lockb|package-lock\.json)$'; then
    NEEDS_INSTALL=1
  fi
fi

if [[ "$NEEDS_INSTALL" -eq 1 ]]; then
  log "Installing dependencies with Bun..."
  if [[ -f "bun.lock" || -f "bun.lockb" ]]; then
    if ! "$BUN_BIN" install --frozen-lockfile; then
      if [[ "$ALLOW_LOCKFILE_UPDATE" == "1" ]]; then
        warn "bun.lock did not match package.json; running unlocked bun install because ALLOW_LOCKFILE_UPDATE=1."
        "$BUN_BIN" install || fail "bun install failed."
      else
        fail "bun install --frozen-lockfile failed (package.json changed without matching bun.lock). Re-run with: ALLOW_LOCKFILE_UPDATE=1 bash $APP_DIR/deploy.sh (or update bun.lock in GitHub)."
      fi
    fi
  else
    "$BUN_BIN" install || fail "bun install failed."
  fi
else
  log "No dependency changes detected — skipping bun install."
fi

# ------------------------------------------------------------------------------
# 5. Build frontend (dist/) and production server (server.cjs)
# ------------------------------------------------------------------------------
log "5/7 Building production bundle (dist/ + server.cjs)..."
BUILD_RESTORE_NEEDED=1
NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}" "$BUN_BIN" run build || fail "Production build failed."

[[ -f "dist/index.html" ]] || fail "Build completed without dist/index.html."
[[ -f "server.cjs" ]] || fail "Build completed without server.cjs."
BUILD_RESTORE_NEEDED=0
log "Build succeeded (dist/index.html and server.cjs verified)."

# ------------------------------------------------------------------------------
# 6. Restart systemd service
# ------------------------------------------------------------------------------
log "6/7 Restarting $SERVICE_NAME..."
sudo systemctl restart "$SERVICE_NAME" || fail "Failed to restart $SERVICE_NAME."
sleep 2

if ! sudo systemctl is-active --quiet "$SERVICE_NAME"; then
  sudo journalctl -u "$SERVICE_NAME" -n 30 --no-pager >&2 || true
  fail "$SERVICE_NAME is not active after restart."
fi
log "$SERVICE_NAME is active."

# ------------------------------------------------------------------------------
# 7. Health check (local + public domain)
# ------------------------------------------------------------------------------
APP_PORT="$(read_env_port "$APP_DIR/.env")"
LOCAL_HEALTH_URL="http://127.0.0.1:${APP_PORT}/api/health"
log "7/7 Running health check against $LOCAL_HEALTH_URL..."

HEALTH_BODY=""
LOCAL_OK=0
for attempt in $(seq 1 "$HEALTH_RETRIES"); do
  if HEALTH_BODY="$(curl -fsS --max-time 5 "$LOCAL_HEALTH_URL" 2>/dev/null)"; then
    if printf '%s' "$HEALTH_BODY" | grep -q '"ok":true'; then
      LOCAL_OK=1
      break
    fi
  fi
  printf '  Waiting for server (%s/%s)...\n' "$attempt" "$HEALTH_RETRIES"
  sleep "$HEALTH_DELAY"
done

if [[ "$LOCAL_OK" -ne 1 ]]; then
  sudo journalctl -u "$SERVICE_NAME" -n 30 --no-pager >&2 || true
  fail "Local health check failed at $LOCAL_HEALTH_URL."
fi

log "Local health response: $HEALTH_BODY"
if printf '%s' "$HEALTH_BODY" | grep -q '"databaseConnected":false'; then
  warn "Server is responding, but /api/health reports databaseConnected=false. Check DATABASE_URL/PostgreSQL connectivity (no data was deleted)."
fi

if [[ -n "$DOMAIN" ]]; then
  PUBLIC_HEALTH_URL="https://${DOMAIN}/api/health"
  if PUBLIC_BODY="$(curl -fsS --max-time 10 "$PUBLIC_HEALTH_URL" 2>/dev/null)"; then
    log "Public HTTPS check OK ($PUBLIC_HEALTH_URL): $PUBLIC_BODY"
  else
    warn "Could not verify $PUBLIC_HEALTH_URL from inside the VPS (check Nginx/Cloudflare/SSL or test in your browser)."
  fi
fi

# Clean up old artifact backups beyond KEEP_BACKUPS (only inside $BACKUP_ROOT)
if [[ -d "$BACKUP_ROOT" && "$KEEP_BACKUPS" =~ ^[0-9]+$ && "$KEEP_BACKUPS" -ge 1 ]]; then
  find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d | sort | head -n -"$KEEP_BACKUPS" | xargs -r rm -rf -- 2>/dev/null || true
fi

printf '\n================================================================\n'
printf 'DEPLOYMENT SUCCESSFUL\n'
printf '  Domain:   https://%s\n' "$DOMAIN"
printf '  Branch:   %s\n' "$BRANCH"
printf '  Commit:   %s -> %s\n' "${PREV_COMMIT:0:8}" "${NEW_COMMIT:0:8}"
printf '  Service:  %s (active)\n' "$SERVICE_NAME"
printf '  Backup:   %s\n' "$BACKUP_DIR"
printf '  Safety:   .env and PostgreSQL database were NOT modified.\n'
printf '================================================================\n'
