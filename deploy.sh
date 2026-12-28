#!/usr/bin/env bash
set -Eeuo pipefail

# ==============================================================================
# SELVIX AI BUILDER — Enterprise Zero-Downtime VPS Deployment & Rollback Script
# ==============================================================================
# Preserves existing Ubuntu + systemd (selvix.service) + Bun architecture while
# also supporting PM2 zero-downtime reload or Docker Compose if detected.
#
# Guarantees:
#   - NEVER deletes or overwrites .env (SHA-256 verified + chmod 600 backup)
#   - NEVER deletes or modifies persistent data/ (copied to backup dir safely)
#   - NEVER drops tables/columns or overwrites PostgreSQL data
#   - NEVER runs destructive git commands (no git reset --hard / git clean)
#   - Database migrations default to RUN_MIGRATIONS=0 (explicit manual opt-in)
#   - Builds are staged (dist.next / server.cjs.next) and swapped atomically
#   - If build, startup, OR health checks fail, automatically restores previous
#     dist/ and server.cjs release and reloads the service (DB stays untouched)
#   - Writes a secret-free deployment report to deployments/latest.json and logs
#     to deployments/logs/deploy-<timestamp>.log
#
# Usage:
#   bash /home/ubuntu/selvix/deploy.sh
#
# Optional overrides:
#   DEPLOY_BRANCH=main             (default: current branch)
#   PROCESS_MANAGER=auto           (auto | pm2 | systemd | docker)
#   PM2_APP_NAME=selvix            (used when PM2 is detected)
#   SERVICE_NAME=selvix.service    (used when systemd is detected)
#   RUN_MIGRATIONS=0               (default: 0; set 1 only with explicit approval)
#   SKIP_RESTART=0                 (set 1 for DB-only or dry build updates)
#   FORCE_INSTALL=0                (set 1 to force dependency reinstall)
#   ALLOW_LOCKFILE_UPDATE=0        (set 1 only if lockfile update is intentional)
#   KEEP_LOGS=30                   (number of persistent deploy logs to retain)
# ==============================================================================

APP_DIR="${APP_DIR:-/home/ubuntu/selvix}"
SERVICE_NAME="${SERVICE_NAME:-selvix.service}"
PM2_APP_NAME="${PM2_APP_NAME:-selvix}"
PROCESS_MANAGER="${PROCESS_MANAGER:-auto}"
DOMAIN="${DOMAIN:-builder.selvixtech.online}"
BACKUP_ROOT="${BACKUP_ROOT:-$HOME/selvix-backups}"
KEEP_BACKUPS="${KEEP_BACKUPS:-5}"
KEEP_LOGS="${KEEP_LOGS:-30}"
HEALTH_RETRIES="${HEALTH_RETRIES:-15}"
HEALTH_DELAY="${HEALTH_DELAY:-2}"
RUN_MIGRATIONS="${RUN_MIGRATIONS:-0}"
SKIP_RESTART="${SKIP_RESTART:-0}"
FORCE_INSTALL="${FORCE_INSTALL:-0}"
FORCE_BUILD="${FORCE_BUILD:-0}"
FORCE_RESTART="${FORCE_RESTART:-0}"
FORCE_MIGRATE="${FORCE_MIGRATE:-0}"
ALLOW_LOCKFILE_UPDATE="${ALLOW_LOCKFILE_UPDATE:-0}"

TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
STAMP_DIR="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="$BACKUP_ROOT/$STAMP_DIR"
REPORT_DIR="$APP_DIR/deployments"
LOG_DIR="$REPORT_DIR/logs"
LOG_FILE="$LOG_DIR/deploy-${STAMP_DIR}.log"
REPORT_FILE="$REPORT_DIR/latest.json"
HISTORY_FILE="$REPORT_DIR/history.jsonl"

ENV_BACKUP=""
ENV_SHA_BEFORE=""
PREV_COMMIT="unknown"
NEW_COMMIT="unknown"
BRANCH="unknown"
DETECTED_PM="none"
STAGING_DIST=""
STAGING_SERVER=""

BUILD_STATUS="pending"
MIGRATION_STATUS="skipped"
BACKEND_HEALTH="unknown"
FRONTEND_HEALTH="unknown"
CATALOG_HEALTH="unknown"
DATABASE_CONNECTED="unknown"
AI_CONFIGURED="unknown"
FIREBASE_CONFIGURED="unknown"
DEPLOYMENT_STATUS="in_progress"
ROLLBACK_STATUS="not_needed"
FAILURE_REASON=""
BUILD_RESTORE_NEEDED=0

# Initialize persistent deployment log (never contains .env secrets)
if mkdir -p "$LOG_DIR" 2>/dev/null; then
  touch "$LOG_FILE" 2>/dev/null || true
  chmod 600 "$LOG_FILE" 2>/dev/null || true
  exec > >(tee -a "$LOG_FILE") 2>&1
fi

log()  { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
warn() { printf '\n[WARNING] %s\n' "$*" >&2; }
fail() {
  FAILURE_REASON="$*"
  printf '\n[ERROR] %s\n' "$*" >&2
  exit 1
}

json_escape() {
  local s="$1"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/}"
  s="${s//$'\t'/\\t}"
  printf '%s' "$s"
}

write_deploy_report() {
  mkdir -p "$REPORT_DIR" 2>/dev/null || true
  local json
  json="$(printf '{\n  "timestamp": "%s",\n  "branch": "%s",\n  "previousCommit": "%s",\n  "commit": "%s",\n  "domain": "%s",\n  "processManager": "%s",\n  "buildStatus": "%s",\n  "migrationStatus": "%s",\n  "backendHealth": "%s",\n  "frontendHealth": "%s",\n  "catalogHealth": "%s",\n  "databaseConnected": "%s",\n  "aiConfigured": "%s",\n  "firebaseConfigured": "%s",\n  "deploymentStatus": "%s",\n  "rollbackStatus": "%s",\n  "logFile": "%s",\n  "backupDir": "%s",\n  "error": "%s"\n}\n' \
    "$(json_escape "$TIMESTAMP")" \
    "$(json_escape "$BRANCH")" \
    "$(json_escape "$PREV_COMMIT")" \
    "$(json_escape "$NEW_COMMIT")" \
    "$(json_escape "$DOMAIN")" \
    "$(json_escape "$DETECTED_PM")" \
    "$(json_escape "$BUILD_STATUS")" \
    "$(json_escape "$MIGRATION_STATUS")" \
    "$(json_escape "$BACKEND_HEALTH")" \
    "$(json_escape "$FRONTEND_HEALTH")" \
    "$(json_escape "$CATALOG_HEALTH")" \
    "$(json_escape "$DATABASE_CONNECTED")" \
    "$(json_escape "$AI_CONFIGURED")" \
    "$(json_escape "$FIREBASE_CONFIGURED")" \
    "$(json_escape "$DEPLOYMENT_STATUS")" \
    "$(json_escape "$ROLLBACK_STATUS")" \
    "$(json_escape "$LOG_FILE")" \
    "$(json_escape "$BACKUP_DIR")" \
    "$(json_escape "$FAILURE_REASON")")"

  printf '%s\n' "$json" > "$REPORT_FILE" 2>/dev/null || true
  printf '%s\n' "$json" | tr -d '\n' >> "$HISTORY_FILE" 2>/dev/null || true
  printf '\n' >> "$HISTORY_FILE" 2>/dev/null || true

  # Keep only last 50 history entries
  if [[ -f "$HISTORY_FILE" ]]; then
    tail -n 50 "$HISTORY_FILE" > "${HISTORY_FILE}.tmp" 2>/dev/null && mv "${HISTORY_FILE}.tmp" "$HISTORY_FILE" 2>/dev/null || true
  fi
}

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

detect_process_manager() {
  if [[ "$PROCESS_MANAGER" != "auto" ]]; then
    DETECTED_PM="$PROCESS_MANAGER"
    if [[ "$DETECTED_PM" == "systemd" && "$SERVICE_NAME" != *.service ]]; then
      SERVICE_NAME="${SERVICE_NAME}.service"
    fi
    return 0
  fi
  if command -v pm2 >/dev/null 2>&1 && pm2 describe "$PM2_APP_NAME" >/dev/null 2>&1; then
    DETECTED_PM="pm2"
  elif command -v systemctl >/dev/null 2>&1 && { systemctl list-unit-files "$SERVICE_NAME" >/dev/null 2>&1 || systemctl list-unit-files "${SERVICE_NAME}.service" >/dev/null 2>&1; }; then
    DETECTED_PM="systemd"
    if [[ "$SERVICE_NAME" != *.service ]]; then
      SERVICE_NAME="${SERVICE_NAME}.service"
    fi
  elif command -v docker >/dev/null 2>&1 && [[ -f "$APP_DIR/docker-compose.yml" || -f "$APP_DIR/compose.yml" ]]; then
    DETECTED_PM="docker"
  else
    DETECTED_PM="systemd"
    if [[ "$SERVICE_NAME" != *.service ]]; then
      SERVICE_NAME="${SERVICE_NAME}.service"
    fi
  fi
}

reload_service() {
  if [[ "$DETECTED_PM" == "pm2" ]]; then
    pm2 reload "$PM2_APP_NAME" --update-env
  elif [[ "$DETECTED_PM" == "docker" ]]; then
    docker compose up -d --build
  else
    sudo systemctl reload-or-restart "$SERVICE_NAME"
  fi
}

check_service_active() {
  if [[ "$DETECTED_PM" == "pm2" ]]; then
    pm2 describe "$PM2_APP_NAME" 2>/dev/null | grep -qi 'online'
  elif [[ "$DETECTED_PM" == "docker" ]]; then
    docker compose ps --status running 2>/dev/null | grep -q .
  else
    sudo systemctl is-active --quiet "$SERVICE_NAME"
  fi
}

print_service_logs() {
  if [[ "$DETECTED_PM" == "pm2" ]]; then
    pm2 logs "$PM2_APP_NAME" --lines 30 --nostream >&2 || true
  elif [[ "$DETECTED_PM" == "docker" ]]; then
    docker compose logs --tail 30 >&2 || true
  else
    sudo journalctl -u "$SERVICE_NAME" -n 30 --no-pager >&2 || true
  fi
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

cleanup_staging_artifacts() {
  if [[ -n "$STAGING_DIST" && -d "$STAGING_DIST" ]]; then
    rm -rf -- "$STAGING_DIST" 2>/dev/null || true
  fi
  if [[ -n "$STAGING_SERVER" && -f "$STAGING_SERVER" ]]; then
    rm -f -- "$STAGING_SERVER" 2>/dev/null || true
  fi
}

restore_and_verify_previous_release() {
  if [[ "$BUILD_RESTORE_NEEDED" -ne 1 ]]; then
    return 0
  fi
  warn "Failure detected — rolling back atomically to previous dist/ and server.cjs (database, data/, and .env untouched)..."
  local restored=0
  if [[ -d "$BACKUP_DIR/dist" ]]; then
    local restore_dist="$APP_DIR/dist.restore.$$"
    local failed_dist="$APP_DIR/dist.failed.$$"
    rm -rf -- "$restore_dist" "$failed_dist" 2>/dev/null || true
    cp -a "$BACKUP_DIR/dist" "$restore_dist"
    if [[ -d "$APP_DIR/dist" ]]; then
      mv "$APP_DIR/dist" "$failed_dist"
    fi
    mv "$restore_dist" "$APP_DIR/dist"
    rm -rf -- "$failed_dist" 2>/dev/null || true
    restored=1
  fi
  if [[ -f "$BACKUP_DIR/server.cjs" ]]; then
    local restore_server="$APP_DIR/server.cjs.restore.$$"
    cp -a "$BACKUP_DIR/server.cjs" "$restore_server"
    mv "$restore_server" "$APP_DIR/server.cjs"
    restored=1
  fi

  if [[ "$restored" -eq 1 && "$SKIP_RESTART" != "1" ]]; then
    if reload_service; then
      sleep 2
      local app_port
      app_port="$(read_env_port "$APP_DIR/.env")"
      if curl -fsS --max-time 5 "http://127.0.0.1:${app_port}/api/health" 2>/dev/null | grep -q '"ok":true'; then
        ROLLBACK_STATUS="succeeded"
        warn "Rollback succeeded — previous working release is live and healthy."
      else
        ROLLBACK_STATUS="failed"
        warn "Rollback reloaded service, but health check did not pass. Inspect logs immediately."
      fi
    else
      ROLLBACK_STATUS="failed"
      warn "Rollback failed to reload $DETECTED_PM service."
    fi
  elif [[ "$restored" -eq 1 ]]; then
    ROLLBACK_STATUS="artifacts_restored"
  else
    ROLLBACK_STATUS="no_backup_artifacts"
  fi
  BUILD_RESTORE_NEEDED=0
}

cleanup_on_error() {
  local exit_code=$?
  cleanup_staging_artifacts
  if [[ $exit_code -ne 0 ]]; then
    DEPLOYMENT_STATUS="failed"
    if [[ "$BUILD_STATUS" == "pending" ]]; then
      BUILD_STATUS="failed"
    fi
    restore_and_verify_previous_release
    verify_or_restore_env
    write_deploy_report
    printf '\n================================================================\n' >&2
    printf 'DEPLOYMENT FAILED (exit code %s)\n' "$exit_code" >&2
    printf '  Reason:   %s\n' "${FAILURE_REASON:-See logs above}" >&2
    printf '  Rollback: %s\n' "$ROLLBACK_STATUS" >&2
    printf '  Safety:   PostgreSQL data, data/, users, projects, and .env preserved.\n' >&2
    printf '  Backup:   %s\n' "$BACKUP_DIR" >&2
    printf '  Log:      %s\n' "$LOG_FILE" >&2
    printf '  Report:   %s\n' "$REPORT_FILE" >&2
    printf '================================================================\n' >&2
  fi
}
trap cleanup_on_error EXIT

# ------------------------------------------------------------------------------
# 1. Pre-flight checks
# ------------------------------------------------------------------------------
log "1/8 Running pre-flight checks..."

[[ -d "$APP_DIR" ]] || fail "Project directory not found: $APP_DIR"
cd "$APP_DIR"

command -v git >/dev/null 2>&1 || fail "git is not installed on this VPS."
command -v curl >/dev/null 2>&1 || fail "curl is not installed on this VPS."

detect_process_manager
log "Detected process manager: $DETECTED_PM"

# Ensure non-interactive SSH shells can locate Bun, Node.js (nvm), and global binaries
[[ -d "$HOME/.bun/bin" ]] && export PATH="$HOME/.bun/bin:$PATH"
[[ -d "/usr/local/bin" ]] && export PATH="/usr/local/bin:$PATH"
if [[ -d "$HOME/.nvm/versions/node" ]]; then
  LATEST_NVM_BIN="$(find "$HOME/.nvm/versions/node" -maxdepth 2 -type d -name bin 2>/dev/null | sort -V | tail -n 1 || true)"
  [[ -n "$LATEST_NVM_BIN" ]] && export PATH="$LATEST_NVM_BIN:$PATH"
fi

RUNTIME_BIN=""
RUNTIME_KIND=""
if command -v bun >/dev/null 2>&1; then
  RUNTIME_BIN="$(command -v bun)"
  RUNTIME_KIND="bun"
elif [[ -x "$HOME/.bun/bin/bun" ]]; then
  RUNTIME_BIN="$HOME/.bun/bin/bun"
  RUNTIME_KIND="bun"
elif [[ -x "/usr/local/bin/bun" ]]; then
  RUNTIME_BIN="/usr/local/bin/bun"
  RUNTIME_KIND="bun"
elif command -v npm >/dev/null 2>&1; then
  RUNTIME_BIN="$(command -v npm)"
  RUNTIME_KIND="npm"
fi
[[ -n "$RUNTIME_BIN" ]] || fail "Neither Bun nor npm was found on this VPS."
log "Using runtime: $RUNTIME_KIND ($RUNTIME_BIN)"

[[ -d ".git" ]] || fail "$APP_DIR is not a Git repository (.git folder missing)."
git remote get-url origin >/dev/null 2>&1 || fail "Git remote 'origin' is not configured."

BRANCH="${DEPLOY_BRANCH:-$(git rev-parse --abbrev-ref HEAD)}"
[[ -n "$BRANCH" && "$BRANCH" != "HEAD" ]] || fail "Git is in detached HEAD state. Set DEPLOY_BRANCH=main."
log "Branch: $BRANCH"

if ! git diff --quiet -- . ':!.env' || ! git diff --cached --quiet -- . ':!.env'; then
  git status --short >&2
  fail "Uncommitted changes detected in tracked files. Commit or stash before deploying."
fi

if [[ -f ".env" ]] && git ls-files --error-unmatch ".env" >/dev/null 2>&1; then
  warn ".env is tracked in Git! Untrack it separately with 'git rm --cached .env'. Existing VPS .env is backed up and SHA-256 verified before/after pull."
fi

# ------------------------------------------------------------------------------
# 2. Backup .env and current working release artifacts (outside Git repo)
# ------------------------------------------------------------------------------
log "2/8 Creating safety backup at $BACKUP_DIR..."
(
  umask 077
  mkdir -p "$BACKUP_DIR"
)

PREV_COMMIT="$(git rev-parse HEAD)"
printf 'timestamp=%s\nbranch=%s\nprev_commit=%s\nprocess_manager=%s\ndomain=%s\n' \
  "$TIMESTAMP" "$BRANCH" "$PREV_COMMIT" "$DETECTED_PM" "$DOMAIN" > "$BACKUP_DIR/deploy-meta.txt"

if [[ -f ".env" ]]; then
  ENV_BACKUP="$BACKUP_DIR/.env.backup"
  cp -p ".env" "$ENV_BACKUP"
  chmod 600 "$ENV_BACKUP" 2>/dev/null || true
  ENV_SHA_BEFORE="$(sha256_file ".env")"
  log "Backed up .env securely (permissions 600, contents never printed)."
else
  warn "No .env file found at $APP_DIR/.env."
fi

if [[ -d "dist" ]]; then
  cp -a "dist" "$BACKUP_DIR/dist"
fi
if [[ -f "server.cjs" ]]; then
  cp -a "server.cjs" "$BACKUP_DIR/server.cjs"
fi
if [[ -d "data" ]]; then
  cp -a "data" "$BACKUP_DIR/data"
  log "Backed up persistent data/ directory (live data/ untouched)."
fi

# ------------------------------------------------------------------------------
# 3. Pull latest code from GitHub (fast-forward only)
# ------------------------------------------------------------------------------
log "3/8 Pulling latest code from origin/$BRANCH..."
git fetch --prune origin "$BRANCH" || fail "git fetch failed for branch $BRANCH."
git pull --ff-only origin "$BRANCH" || fail "git pull --ff-only failed (branches diverged or conflict)."

verify_or_restore_env

NEW_COMMIT="$(git rev-parse HEAD)"
log "Commit: ${PREV_COMMIT:0:8} -> ${NEW_COMMIT:0:8}"

# Compute changed files between previous and new commit (empty when manual redeploy on same SHA)
CHANGED_FILES=""
if [[ "$PREV_COMMIT" != "$NEW_COMMIT" ]]; then
  CHANGED_FILES="$(git diff --name-only "$PREV_COMMIT" "$NEW_COMMIT" || true)"
  log "Changed files count: $(printf '%s\n' "$CHANGED_FILES" | sed '/^$/d' | wc -l | tr -d ' ')"
fi

# ------------------------------------------------------------------------------
# 4. Install dependencies when changed
# ------------------------------------------------------------------------------
log "4/8 Checking dependencies..."
NEEDS_INSTALL=0
if [[ "$FORCE_INSTALL" == "1" || ! -d "node_modules" ]]; then
  NEEDS_INSTALL=1
elif [[ -n "$CHANGED_FILES" ]]; then
  if printf '%s\n' "$CHANGED_FILES" | grep -Eq '^(package\.json|bun\.lock|bun\.lockb|package-lock\.json)$'; then
    NEEDS_INSTALL=1
  fi
fi

if [[ "$NEEDS_INSTALL" -eq 1 ]]; then
  log "Installing dependencies ($RUNTIME_KIND)..."
  if [[ "$RUNTIME_KIND" == "bun" ]]; then
    if [[ -f "bun.lock" || -f "bun.lockb" ]]; then
      if ! "$RUNTIME_BIN" install --frozen-lockfile; then
        if [[ "$ALLOW_LOCKFILE_UPDATE" == "1" ]]; then
          warn "Running unlocked bun install because ALLOW_LOCKFILE_UPDATE=1."
          "$RUNTIME_BIN" install || fail "bun install failed."
        else
          fail "bun install --frozen-lockfile failed (update bun.lock or pass ALLOW_LOCKFILE_UPDATE=1)."
        fi
      fi
    else
      "$RUNTIME_BIN" install || fail "bun install failed."
    fi
  else
    npm ci --include=dev || fail "npm ci failed."
  fi
else
  log "No dependency changes detected — skipping install."
fi

# ------------------------------------------------------------------------------
# 5. Run safe, tracked PostgreSQL migrations BEFORE reloading service (when needed)
# ------------------------------------------------------------------------------
NEEDS_MIGRATE=0
if [[ "$RUN_MIGRATIONS" == "1" ]]; then
  if [[ "$FORCE_MIGRATE" == "1" || ! -f "$REPORT_DIR/migration-status.json" || "$PREV_COMMIT" == "$NEW_COMMIT" ]]; then
    NEEDS_MIGRATE=1
  elif printf '%s\n' "$CHANGED_FILES" | grep -Eq '^(migrations/|scripts/db-migrate\.ts$|src/db/|supabase/)'; then
    NEEDS_MIGRATE=1
  fi
fi

if [[ "$NEEDS_MIGRATE" -eq 1 ]]; then
  log "5/8 Running safe transactional database migrations..."
  mkdir -p "$REPORT_DIR"
  if [[ "$RUNTIME_KIND" == "bun" ]]; then
    "$RUNTIME_BIN" run db:migrate -- --backup --verify-catalog --backup-dir "$BACKUP_DIR/db" --report "$REPORT_DIR/migration-status.json" || {
      MIGRATION_STATUS="failed"
      fail "Database migration failed (transaction rolled back; live service was NOT restarted)."
    }
  else
    npm run db:migrate -- --backup --verify-catalog --backup-dir "$BACKUP_DIR/db" --report "$REPORT_DIR/migration-status.json" || {
      MIGRATION_STATUS="failed"
      fail "Database migration failed (transaction rolled back; live service was NOT restarted)."
    }
  fi
  MIGRATION_STATUS="succeeded"
elif [[ "$RUN_MIGRATIONS" != "1" ]]; then
  log "5/8 Skipping database migrations (RUN_MIGRATIONS=0)."
  MIGRATION_STATUS="skipped"
else
  log "5/8 No database migration/schema changes detected — skipping db:migrate."
  MIGRATION_STATUS="skipped_no_changes"
fi

# ------------------------------------------------------------------------------
# 6. Build frontend (dist/) and production server (server.cjs) when needed
# ------------------------------------------------------------------------------
NEEDS_BUILD=0
if [[ "$FORCE_BUILD" == "1" || "$NEEDS_INSTALL" -eq 1 || ! -f "dist/index.html" || ! -f "server.cjs" || "$PREV_COMMIT" == "$NEW_COMMIT" ]]; then
  NEEDS_BUILD=1
elif printf '%s\n' "$CHANGED_FILES" | grep -Eq '^(src/|public/|index\.html$|server\.ts$|vite\.config\.ts$|tsconfig\.json$|package\.json$|package-lock\.json$|bun\.lock$|bun\.lockb$|supabase/|firebase-applet-config\.json$|metadata\.json$)'; then
  NEEDS_BUILD=1
fi

if [[ "$NEEDS_BUILD" -eq 1 ]]; then
  log "6/8 Staging production build (dist.next + server.cjs.next)..."
  STAGING_DIST="$APP_DIR/dist.next.$$"
  STAGING_SERVER="$APP_DIR/server.cjs.next.$$"
  rm -rf -- "$STAGING_DIST" "$STAGING_SERVER"

  VITE_BIN="$APP_DIR/node_modules/.bin/vite"
  ESBUILD_BIN="$APP_DIR/node_modules/.bin/esbuild"
  if [[ -x "$VITE_BIN" && -x "$ESBUILD_BIN" ]]; then
    NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}" "$VITE_BIN" build --outDir "$STAGING_DIST" || {
      BUILD_STATUS="failed"
      fail "Staged frontend build failed (live dist/ untouched)."
    }
    if [[ -d "$APP_DIR/src/assets" && ! -d "$STAGING_DIST/src/assets" ]]; then
      cp -a "$APP_DIR/src/assets" "$STAGING_DIST/src/assets"
    fi
    "$ESBUILD_BIN" server.ts --bundle --platform=node --format=cjs --outfile="$STAGING_SERVER" --packages=external || {
      BUILD_STATUS="failed"
      fail "Staged server build failed (live server.cjs untouched)."
    }
    [[ -f "$STAGING_DIST/index.html" ]] || { BUILD_STATUS="failed"; fail "Staged build missing dist/index.html."; }
    [[ -f "$STAGING_SERVER" ]] || { BUILD_STATUS="failed"; fail "Staged build missing server.cjs."; }
    if command -v node >/dev/null 2>&1; then
      node --check "$STAGING_SERVER" || { BUILD_STATUS="failed"; fail "Staged server.cjs failed syntax verification."; }
    fi

    log "Swapping staged release atomically into dist/ and server.cjs..."
    BUILD_RESTORE_NEEDED=1
    PREV_DIST_TMP="$APP_DIR/dist.prev.$$"
    rm -rf -- "$PREV_DIST_TMP"
    if [[ -d "$APP_DIR/dist" ]]; then
      mv "$APP_DIR/dist" "$PREV_DIST_TMP"
    fi
    mv "$STAGING_DIST" "$APP_DIR/dist"
    STAGING_DIST=""
    mv "$STAGING_SERVER" "$APP_DIR/server.cjs"
    STAGING_SERVER=""
    rm -rf -- "$PREV_DIST_TMP" 2>/dev/null || true
  else
    BUILD_RESTORE_NEEDED=1
    NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}" "$RUNTIME_BIN" run build || {
      BUILD_STATUS="failed"
      fail "Production build failed."
    }
    [[ -f "dist/index.html" ]] || { BUILD_STATUS="failed"; fail "Build completed without dist/index.html."; }
    [[ -f "server.cjs" ]] || { BUILD_STATUS="failed"; fail "Build completed without server.cjs."; }
    if command -v node >/dev/null 2>&1; then
      node --check server.cjs || { BUILD_STATUS="failed"; fail "server.cjs failed syntax verification."; }
    fi
  fi

  BUILD_STATUS="succeeded"
  log "Build verified and activated atomically (dist/index.html and server.cjs OK)."
else
  BUILD_STATUS="skipped_no_changes"
  log "6/8 No application source/build changes detected — skipping build."
fi

# ------------------------------------------------------------------------------
# 7. Reload application process ONLY when necessary (no VPS reboot)
# ------------------------------------------------------------------------------
NEEDS_RESTART=0
if [[ "$SKIP_RESTART" != "1" ]]; then
  if [[ "$FORCE_RESTART" == "1" || "$NEEDS_BUILD" -eq 1 || "$PREV_COMMIT" == "$NEW_COMMIT" ]]; then
    NEEDS_RESTART=1
  elif printf '%s\n' "$CHANGED_FILES" | grep -Eq '^(server\.ts$|src/server/|src/db/|src/lib/|package\.json$|supabase/)'; then
    NEEDS_RESTART=1
  fi
fi

if [[ "$SKIP_RESTART" == "1" ]]; then
  log "7/8 Skipping service reload (SKIP_RESTART=1)."
  BUILD_RESTORE_NEEDED=0
elif [[ "$NEEDS_RESTART" -eq 1 ]]; then
  log "7/8 Reloading application via $DETECTED_PM..."
  reload_service || fail "Failed to reload application via $DETECTED_PM."
  sleep 2
  if ! check_service_active; then
    print_service_logs
    fail "Application process is not active after reload ($DETECTED_PM)."
  fi
  log "Application process is active ($DETECTED_PM)."
else
  log "7/8 No runtime/build changes detected — keeping live service running (zero-restart)."
fi

# ------------------------------------------------------------------------------
# 8. Comprehensive Health Checks (backend, database, frontend, catalog, HTTPS)
# ------------------------------------------------------------------------------
APP_PORT="$(read_env_port "$APP_DIR/.env")"
if [[ "$SKIP_RESTART" != "1" ]]; then
  log "8/8 Running production health checks on port $APP_PORT..."
  HEALTH_BODY=""
  LOCAL_OK=0
  for attempt in $(seq 1 "$HEALTH_RETRIES"); do
    if HEALTH_BODY="$(curl -fsS --max-time 5 "http://127.0.0.1:${APP_PORT}/api/health" 2>/dev/null)"; then
      if printf '%s' "$HEALTH_BODY" | grep -q '"ok":true'; then
        LOCAL_OK=1
        break
      fi
    fi
    printf '  Waiting for backend health (%s/%s)...\n' "$attempt" "$HEALTH_RETRIES"
    sleep "$HEALTH_DELAY"
  done

  if [[ "$LOCAL_OK" -ne 1 ]]; then
    BACKEND_HEALTH="failed"
    print_service_logs
    fail "Backend health check failed at http://127.0.0.1:${APP_PORT}/api/health."
  fi
  BACKEND_HEALTH="healthy"

  if printf '%s' "$HEALTH_BODY" | grep -q '"databaseConnected":true'; then
    DATABASE_CONNECTED="true"
  elif printf '%s' "$HEALTH_BODY" | grep -q '"databaseConnected":false'; then
    DATABASE_CONNECTED="false"
    warn "Backend reports databaseConnected=false. Verify DATABASE_URL/PostgreSQL."
  fi

  if printf '%s' "$HEALTH_BODY" | grep -q '"aiConfigured":true'; then
    AI_CONFIGURED="true"
  elif printf '%s' "$HEALTH_BODY" | grep -q '"aiConfigured":false'; then
    AI_CONFIGURED="false"
    warn "Backend reports aiConfigured=false. Verify AI provider API keys in .env or Admin API Vault."
  fi

  if printf '%s' "$HEALTH_BODY" | grep -q '"firebaseConfigured":true'; then
    FIREBASE_CONFIGURED="true"
  elif printf '%s' "$HEALTH_BODY" | grep -q '"firebaseConfigured":false'; then
    FIREBASE_CONFIGURED="false"
    warn "Backend reports firebaseConfigured=false. Verify Firebase Admin credentials."
  fi

  # Frontend HTML check
  FE_CODE="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:${APP_PORT}/" || echo '000')"
  if [[ "$FE_CODE" == "200" ]]; then
    FRONTEND_HEALTH="healthy"
  else
    FRONTEND_HEALTH="failed_http_${FE_CODE}"
    fail "Frontend check failed (HTTP $FE_CODE at http://127.0.0.1:${APP_PORT}/)."
  fi

  # Important API endpoint check
  CAT_CODE="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 8 "http://127.0.0.1:${APP_PORT}/api/public/catalog" || echo '000')"
  if [[ "$CAT_CODE" == "200" ]]; then
    CATALOG_HEALTH="healthy"
  else
    CATALOG_HEALTH="degraded_http_${CAT_CODE}"
    warn "Catalog endpoint returned HTTP $CAT_CODE (check logs)."
  fi

  # Public HTTPS check (non-blocking warning if DNS/CF hairpin isn't allowed locally)
  if [[ -n "$DOMAIN" ]]; then
    if curl -fsS --max-time 10 "https://${DOMAIN}/api/health" >/dev/null 2>&1; then
      log "Public HTTPS check OK: https://${DOMAIN}/api/health"
    else
      warn "Could not reach https://${DOMAIN}/api/health from inside VPS (verify Nginx/SSL/Cloudflare externally)."
    fi
  fi
fi

# Release verified — no rollback needed!
BUILD_RESTORE_NEEDED=0
DEPLOYMENT_STATUS="succeeded"
write_deploy_report

# Prune old artifact backups beyond KEEP_BACKUPS
if [[ -d "$BACKUP_ROOT" && "$KEEP_BACKUPS" =~ ^[0-9]+$ && "$KEEP_BACKUPS" -ge 1 ]]; then
  find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d ! -name 'pre-rollback-*' | sort | head -n -"$KEEP_BACKUPS" | xargs -r rm -rf -- 2>/dev/null || true
fi

# Prune old deployment logs beyond KEEP_LOGS
if [[ -d "$LOG_DIR" && "$KEEP_LOGS" =~ ^[0-9]+$ && "$KEEP_LOGS" -ge 1 ]]; then
  find "$LOG_DIR" -mindepth 1 -maxdepth 1 -type f -name 'deploy-*.log' | sort | head -n -"$KEEP_LOGS" | xargs -r rm -f -- 2>/dev/null || true
fi

printf '\n================================================================\n'
printf 'DEPLOYMENT SUCCESSFUL\n'
printf '  Domain:     https://%s\n' "$DOMAIN"
printf '  Branch:     %s\n' "$BRANCH"
printf '  Commit:     %s -> %s\n' "${PREV_COMMIT:0:8}" "${NEW_COMMIT:0:8}"
printf '  Manager:    %s\n' "$DETECTED_PM"
printf '  Build:      %s\n' "$BUILD_STATUS"
printf '  Migrations: %s\n' "$MIGRATION_STATUS"
printf '  Backend:    %s (DB: %s | AI: %s | Firebase: %s)\n' "$BACKEND_HEALTH" "$DATABASE_CONNECTED" "$AI_CONFIGURED" "$FIREBASE_CONFIGURED"
printf '  Frontend:   %s\n' "$FRONTEND_HEALTH"
printf '  Catalog:    %s\n' "$CATALOG_HEALTH"
printf '  Rollback:   %s\n' "$ROLLBACK_STATUS"
printf '  Backup:     %s\n' "$BACKUP_DIR"
printf '  Log:        %s\n' "$LOG_FILE"
printf '  Report:     %s\n' "$REPORT_FILE"
printf '================================================================\n'
