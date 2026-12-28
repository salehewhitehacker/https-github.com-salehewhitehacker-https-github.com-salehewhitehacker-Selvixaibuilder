#!/usr/bin/env bash
set -Eeuo pipefail

# ==============================================================================
# SELVIX AI BUILDER — Standalone Safe Rollback Script
# ==============================================================================
# Restores a previously backed-up release (dist/ + server.cjs) atomically.
# If the rollback reload or post-rollback health validation fails, AUTOMATICALLY
# restores the previously active release that was snapshotted before rollback!
#
# Guarantees:
#   - NEVER modifies or deletes .env (SHA-256 verified before and after)
#   - NEVER modifies or deletes persistent data/ (generated media & uploads)
#   - NEVER modifies PostgreSQL tables or records
#   - NEVER runs destructive Git commands
#   - Always snapshots the currently active release to pre-rollback-<timestamp>
#     before applying the target backup, enabling automatic recovery if the
#     rollback itself fails validation
#   - Writes logs to deployments/logs/rollback-<timestamp>.log and updates
#     deployments/latest.json + deployments/history.jsonl
#
# Usage:
#   bash /home/ubuntu/selvix/rollback.sh --list
#   bash /home/ubuntu/selvix/rollback.sh --dry-run [backup_dir]
#   bash /home/ubuntu/selvix/rollback.sh [backup_dir]
#
# Environment overrides:
#   APP_DIR=/home/ubuntu/selvix
#   BACKUP_ROOT=$HOME/selvix-backups
#   SERVICE_NAME=selvix.service
#   PM2_APP_NAME=selvix
#   PROCESS_MANAGER=auto           (auto | pm2 | systemd | docker)
#   DOMAIN=builder.selvixtech.online
#   HEALTH_RETRIES=12
#   HEALTH_DELAY=2
#   SKIP_RESTART=0                 (set 1 for dry artifact verification tests)
#   FORCE_HEALTH_CHECK=0           (set 1 to run HTTP health checks even when SKIP_RESTART=1)
# ==============================================================================

APP_DIR="${APP_DIR:-/home/ubuntu/selvix}"
SERVICE_NAME="${SERVICE_NAME:-selvix.service}"
PM2_APP_NAME="${PM2_APP_NAME:-selvix}"
PROCESS_MANAGER="${PROCESS_MANAGER:-auto}"
DOMAIN="${DOMAIN:-builder.selvixtech.online}"
BACKUP_ROOT="${BACKUP_ROOT:-$HOME/selvix-backups}"
HEALTH_RETRIES="${HEALTH_RETRIES:-12}"
HEALTH_DELAY="${HEALTH_DELAY:-2}"
SKIP_RESTART="${SKIP_RESTART:-0}"
FORCE_HEALTH_CHECK="${FORCE_HEALTH_CHECK:-0}"
DRY_RUN=0
LIST_ONLY=0
TARGET_ARG=""

for arg in "$@"; do
  case "$arg" in
    --list|-l)
      LIST_ONLY=1
      ;;
    --dry-run|-n)
      DRY_RUN=1
      ;;
    --help|-h)
      sed -n '4,36p' "$0"
      exit 0
      ;;
    -*)
      printf '[ERROR] Unknown option: %s\n' "$arg" >&2
      exit 1
      ;;
    *)
      if [[ -n "$TARGET_ARG" ]]; then
        printf '[ERROR] Multiple backup paths provided: %s and %s\n' "$TARGET_ARG" "$arg" >&2
        exit 1
      fi
      TARGET_ARG="$arg"
      ;;
  esac
done

TIMESTAMP="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
STAMP_DIR="$(date -u +%Y%m%dT%H%M%SZ)"
REPORT_DIR="$APP_DIR/deployments"
LOG_DIR="$REPORT_DIR/logs"
LOG_FILE="$LOG_DIR/rollback-${STAMP_DIR}.log"
REPORT_FILE="$REPORT_DIR/latest.json"
HISTORY_FILE="$REPORT_DIR/history.jsonl"
PRE_ROLLBACK_DIR="$BACKUP_ROOT/pre-rollback-${STAMP_DIR}"

DETECTED_PM="none"
TARGET_BACKUP=""
ENV_SHA_BEFORE=""
ROLLBACK_RESULT="pending"
PREV_RELEASE_RESTORED="not_needed"
BACKEND_HEALTH="unknown"
FRONTEND_HEALTH="unknown"
DATABASE_CONNECTED="unknown"
AI_CONFIGURED="unknown"
FIREBASE_CONFIGURED="unknown"
FAILURE_REASON=""
SWAP_APPLIED=0

if [[ "$LIST_ONLY" -eq 0 && "$DRY_RUN" -eq 0 ]]; then
  if mkdir -p "$LOG_DIR" 2>/dev/null; then
    touch "$LOG_FILE" 2>/dev/null || true
    chmod 600 "$LOG_FILE" 2>/dev/null || true
    exec > >(tee -a "$LOG_FILE") 2>&1
  fi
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

write_rollback_report() {
  [[ "$DRY_RUN" -eq 1 || "$LIST_ONLY" -eq 1 ]] && return 0
  mkdir -p "$REPORT_DIR" 2>/dev/null || true
  local json
  json="$(printf '{\n  "timestamp": "%s",\n  "operation": "rollback",\n  "domain": "%s",\n  "processManager": "%s",\n  "targetBackup": "%s",\n  "preRollbackSnapshot": "%s",\n  "rollbackStatus": "%s",\n  "previousReleaseRestored": "%s",\n  "backendHealth": "%s",\n  "frontendHealth": "%s",\n  "databaseConnected": "%s",\n  "aiConfigured": "%s",\n  "firebaseConfigured": "%s",\n  "logFile": "%s",\n  "error": "%s"\n}\n' \
    "$(json_escape "$TIMESTAMP")" \
    "$(json_escape "$DOMAIN")" \
    "$(json_escape "$DETECTED_PM")" \
    "$(json_escape "$TARGET_BACKUP")" \
    "$(json_escape "$PRE_ROLLBACK_DIR")" \
    "$(json_escape "$ROLLBACK_RESULT")" \
    "$(json_escape "$PREV_RELEASE_RESTORED")" \
    "$(json_escape "$BACKEND_HEALTH")" \
    "$(json_escape "$FRONTEND_HEALTH")" \
    "$(json_escape "$DATABASE_CONNECTED")" \
    "$(json_escape "$AI_CONFIGURED")" \
    "$(json_escape "$FIREBASE_CONFIGURED")" \
    "$(json_escape "$LOG_FILE")" \
    "$(json_escape "$FAILURE_REASON")")"

  printf '%s\n' "$json" > "$REPORT_FILE" 2>/dev/null || true
  printf '%s\n' "$json" | tr -d '\n' >> "$HISTORY_FILE" 2>/dev/null || true
  printf '\n' >> "$HISTORY_FILE" 2>/dev/null || true
  if [[ -f "$HISTORY_FILE" ]]; then
    tail -n 50 "$HISTORY_FILE" > "${HISTORY_FILE}.tmp" 2>/dev/null && mv "${HISTORY_FILE}.tmp" "$HISTORY_FILE" 2>/dev/null || true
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
    docker compose up -d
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

validate_release_artifacts() {
  local dir="$1"
  local label="$2"
  [[ -d "$dir" ]] || fail "$label directory does not exist: $dir"
  [[ -f "$dir/dist/index.html" ]] || fail "$label is missing dist/index.html: $dir/dist/index.html"
  [[ -f "$dir/server.cjs" ]] || fail "$label is missing server.cjs: $dir/server.cjs"
  if command -v node >/dev/null 2>&1; then
    node --check "$dir/server.cjs" || fail "$label server.cjs failed syntax verification: $dir/server.cjs"
  fi
}

swap_release_from_dir() {
  local source_dir="$1"
  local stage_dist="$APP_DIR/dist.rollback.$$"
  local old_dist="$APP_DIR/dist.old.$$"
  local stage_server="$APP_DIR/server.cjs.rollback.$$"

  rm -rf -- "$stage_dist" "$old_dist" "$stage_server"
  cp -a "$source_dir/dist" "$stage_dist"
  cp -a "$source_dir/server.cjs" "$stage_server"

  if [[ -d "$APP_DIR/dist" ]]; then
    mv "$APP_DIR/dist" "$old_dist"
  fi
  mv "$stage_dist" "$APP_DIR/dist"
  mv "$stage_server" "$APP_DIR/server.cjs"
  rm -rf -- "$old_dist" 2>/dev/null || true
}

verify_env_unchanged() {
  if [[ -z "$ENV_SHA_BEFORE" || "$ENV_SHA_BEFORE" == "unavailable" ]]; then
    return 0
  fi
  if [[ ! -f "$APP_DIR/.env" ]]; then
    warn ".env disappeared unexpectedly — restoring from pre-rollback snapshot!"
    if [[ -f "$PRE_ROLLBACK_DIR/.env.backup" ]]; then
      cp -p "$PRE_ROLLBACK_DIR/.env.backup" "$APP_DIR/.env"
      chmod 600 "$APP_DIR/.env" 2>/dev/null || true
    fi
    return 0
  fi
  local env_sha_after
  env_sha_after="$(sha256_file "$APP_DIR/.env")"
  if [[ "$env_sha_after" != "$ENV_SHA_BEFORE" ]]; then
    warn ".env checksum changed unexpectedly — restoring from pre-rollback snapshot!"
    if [[ -f "$PRE_ROLLBACK_DIR/.env.backup" ]]; then
      cp -p "$PRE_ROLLBACK_DIR/.env.backup" "$APP_DIR/.env"
      chmod 600 "$APP_DIR/.env" 2>/dev/null || true
    fi
  fi
}

run_http_health_checks() {
  local app_port="$1"
  local body=""
  local ok=0
  for attempt in $(seq 1 "$HEALTH_RETRIES"); do
    if body="$(curl -fsS --max-time 5 "http://127.0.0.1:${app_port}/api/health" 2>/dev/null)"; then
      if printf '%s' "$body" | grep -q '"ok":true'; then
        ok=1
        break
      fi
    fi
    printf '  Waiting for backend health (%s/%s)...\n' "$attempt" "$HEALTH_RETRIES"
    sleep "$HEALTH_DELAY"
  done

  if [[ "$ok" -ne 1 ]]; then
    BACKEND_HEALTH="failed"
    return 1
  fi
  BACKEND_HEALTH="healthy"

  if printf '%s' "$body" | grep -q '"databaseConnected":true'; then
    DATABASE_CONNECTED="true"
  elif printf '%s' "$body" | grep -q '"databaseConnected":false'; then
    DATABASE_CONNECTED="false"
  fi
  if printf '%s' "$body" | grep -q '"aiConfigured":true'; then
    AI_CONFIGURED="true"
  elif printf '%s' "$body" | grep -q '"aiConfigured":false'; then
    AI_CONFIGURED="false"
  fi
  if printf '%s' "$body" | grep -q '"firebaseConfigured":true'; then
    FIREBASE_CONFIGURED="true"
  elif printf '%s' "$body" | grep -q '"firebaseConfigured":false'; then
    FIREBASE_CONFIGURED="false"
  fi

  local fe_code
  fe_code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:${app_port}/" || echo '000')"
  if [[ "$fe_code" != "200" ]]; then
    FRONTEND_HEALTH="failed_http_${fe_code}"
    return 1
  fi
  FRONTEND_HEALTH="healthy"
  return 0
}

restore_previously_active_release() {
  if [[ "$SWAP_APPLIED" -ne 1 ]]; then
    return 0
  fi
  if [[ ! -d "$PRE_ROLLBACK_DIR/dist" || ! -f "$PRE_ROLLBACK_DIR/server.cjs" ]]; then
    PREV_RELEASE_RESTORED="no_snapshot"
    warn "No pre-rollback snapshot available to restore previously active release."
    return 0
  fi

  warn "Rollback validation failed — restoring the previously active release from $PRE_ROLLBACK_DIR..."
  swap_release_from_dir "$PRE_ROLLBACK_DIR"
  SWAP_APPLIED=0

  if [[ "$SKIP_RESTART" != "1" ]]; then
    if ! reload_service; then
      PREV_RELEASE_RESTORED="reload_failed"
      warn "Failed to reload service after restoring previously active release."
      return 0
    fi
    sleep 2
  fi

  if [[ "$SKIP_RESTART" != "1" || "$FORCE_HEALTH_CHECK" == "1" ]]; then
    local app_port
    app_port="$(read_env_port "$APP_DIR/.env")"
    if curl -fsS --max-time 5 "http://127.0.0.1:${app_port}/api/health" 2>/dev/null | grep -q '"ok":true'; then
      PREV_RELEASE_RESTORED="succeeded"
      warn "Previously active release restored and passing /api/health."
    else
      PREV_RELEASE_RESTORED="health_failed"
      warn "Previously active release restored, but /api/health check still failed — inspect logs immediately."
    fi
  else
    PREV_RELEASE_RESTORED="artifacts_restored"
    warn "Previously active release artifacts restored (service reload skipped)."
  fi
}

cleanup_on_exit() {
  local exit_code=$?
  rm -rf -- "$APP_DIR/dist.rollback.$$" "$APP_DIR/dist.old.$$" "$APP_DIR/server.cjs.rollback.$$" 2>/dev/null || true
  if [[ $exit_code -ne 0 && "$LIST_ONLY" -eq 0 && "$DRY_RUN" -eq 0 ]]; then
    ROLLBACK_RESULT="failed"
    restore_previously_active_release
    verify_env_unchanged
    write_rollback_report
    printf '\n================================================================\n' >&2
    printf 'ROLLBACK FAILED (exit code %s)\n' "$exit_code" >&2
    printf '  Reason:             %s\n' "${FAILURE_REASON:-See logs above}" >&2
    printf '  Target Backup:      %s\n' "${TARGET_BACKUP:-none}" >&2
    printf '  Previous Restored:  %s\n' "$PREV_RELEASE_RESTORED" >&2
    printf '  Snapshot Kept:      %s\n' "$PRE_ROLLBACK_DIR" >&2
    printf '  Safety:             .env, data/, and PostgreSQL untouched.\n' >&2
    printf '  Log:                %s\n' "$LOG_FILE" >&2
    printf '================================================================\n' >&2
  fi
}
trap cleanup_on_exit EXIT

# ------------------------------------------------------------------------------
# Backup listing mode (--list)
# ------------------------------------------------------------------------------
if [[ "$LIST_ONLY" -eq 1 ]]; then
  if [[ ! -d "$BACKUP_ROOT" ]]; then
    printf 'No backup directory found at %s\n' "$BACKUP_ROOT"
    exit 0
  fi
  printf 'Available backups in %s:\n' "$BACKUP_ROOT"
  found=0
  while IFS= read -r dir; do
    [[ -n "$dir" ]] || continue
    if [[ -f "$dir/dist/index.html" && -f "$dir/server.cjs" ]]; then
      printf '  %s\n' "$dir"
      found=1
    fi
  done < <(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d ! -name 'pre-rollback-*' | sort -r)
  if [[ "$found" -eq 0 ]]; then
    printf '  (none with valid dist/index.html and server.cjs)\n'
  fi
  exit 0
fi

# ------------------------------------------------------------------------------
# 1. Pre-flight & target backup resolution
# ------------------------------------------------------------------------------
log "1/5 Resolving target backup and running pre-flight checks..."
[[ -d "$APP_DIR" ]] || fail "Project directory not found: $APP_DIR"
[[ -d "$BACKUP_ROOT" ]] || fail "Backup root directory not found: $BACKUP_ROOT"

if [[ -n "$TARGET_ARG" ]]; then
  TARGET_BACKUP="$TARGET_ARG"
else
  TARGET_BACKUP="$(find "$BACKUP_ROOT" -mindepth 1 -maxdepth 1 -type d ! -name 'pre-rollback-*' | sort -r | while IFS= read -r dir; do
    if [[ -f "$dir/dist/index.html" && -f "$dir/server.cjs" ]]; then
      printf '%s\n' "$dir"
      break
    fi
  done || true)"
fi

[[ -n "$TARGET_BACKUP" ]] || fail "No valid backup with dist/index.html and server.cjs found in $BACKUP_ROOT."
validate_release_artifacts "$TARGET_BACKUP" "Target backup"
detect_process_manager

log "Target backup verified: $TARGET_BACKUP"
log "Process manager:        $DETECTED_PM"
log "Protected paths:        .env, data/, PostgreSQL (never modified)"

if [[ "$DRY_RUN" -eq 1 ]]; then
  printf '\n[DRY RUN] Would snapshot active release from %s to %s\n' "$APP_DIR" "$PRE_ROLLBACK_DIR"
  printf '[DRY RUN] Would restore dist/ and server.cjs from %s\n' "$TARGET_BACKUP"
  printf '[DRY RUN] Would reload via %s and verify /api/health (SKIP_RESTART=%s)\n' "$DETECTED_PM" "$SKIP_RESTART"
  exit 0
fi

# ------------------------------------------------------------------------------
# 2. Snapshot currently active release so we can restore it if rollback fails
# ------------------------------------------------------------------------------
log "2/5 Snapshotting currently active release to $PRE_ROLLBACK_DIR..."
(
  umask 077
  mkdir -p "$PRE_ROLLBACK_DIR"
)
if [[ -f "$APP_DIR/.env" ]]; then
  ENV_SHA_BEFORE="$(sha256_file "$APP_DIR/.env")"
  cp -p "$APP_DIR/.env" "$PRE_ROLLBACK_DIR/.env.backup"
  chmod 600 "$PRE_ROLLBACK_DIR/.env.backup" 2>/dev/null || true
fi
if [[ -d "$APP_DIR/dist" ]]; then
  cp -a "$APP_DIR/dist" "$PRE_ROLLBACK_DIR/dist"
fi
if [[ -f "$APP_DIR/server.cjs" ]]; then
  cp -a "$APP_DIR/server.cjs" "$PRE_ROLLBACK_DIR/server.cjs"
fi
printf 'timestamp=%s\ntarget_backup=%s\nprocess_manager=%s\n' \
  "$TIMESTAMP" "$TARGET_BACKUP" "$DETECTED_PM" > "$PRE_ROLLBACK_DIR/rollback-meta.txt"

# ------------------------------------------------------------------------------
# 3. Atomically swap target backup release into place
# ------------------------------------------------------------------------------
log "3/5 Swapping release atomically from $TARGET_BACKUP..."
SWAP_APPLIED=1
swap_release_from_dir "$TARGET_BACKUP"
verify_env_unchanged

# ------------------------------------------------------------------------------
# 4. Reload service (unless SKIP_RESTART=1)
# ------------------------------------------------------------------------------
if [[ "$SKIP_RESTART" == "1" ]]; then
  log "4/5 Skipping service reload (SKIP_RESTART=1)."
else
  log "4/5 Reloading service via $DETECTED_PM..."
  reload_service || fail "Service reload failed via $DETECTED_PM."
  sleep 2
  check_service_active || fail "Service is not active after rollback reload ($DETECTED_PM)."
fi

# ------------------------------------------------------------------------------
# 5. Validate rollback health (restores previously active release on failure)
# ------------------------------------------------------------------------------
if [[ "$SKIP_RESTART" != "1" || "$FORCE_HEALTH_CHECK" == "1" ]]; then
  APP_PORT="$(read_env_port "$APP_DIR/.env")"
  log "5/5 Validating rolled-back release at http://127.0.0.1:${APP_PORT}/api/health..."
  run_http_health_checks "$APP_PORT" || fail "Post-rollback health validation failed (backend=$BACKEND_HEALTH, frontend=$FRONTEND_HEALTH)."

  if [[ -n "$DOMAIN" && "$SKIP_RESTART" != "1" ]]; then
    if curl -fsS --max-time 10 "https://${DOMAIN}/api/health" >/dev/null 2>&1; then
      log "Public HTTPS check OK: https://${DOMAIN}/api/health"
    else
      warn "Could not reach https://${DOMAIN}/api/health from inside VPS (verify externally)."
    fi
  fi
else
  log "5/5 Artifact verification skipped (SKIP_RESTART=1 and FORCE_HEALTH_CHECK=0)."
fi

SWAP_APPLIED=0
ROLLBACK_RESULT="succeeded"
write_rollback_report

printf '\n================================================================\n'
printf 'ROLLBACK SUCCESSFUL\n'
printf '  Target Backup: %s\n' "$TARGET_BACKUP"
printf '  Snapshot Kept: %s\n' "$PRE_ROLLBACK_DIR"
printf '  Manager:       %s\n' "$DETECTED_PM"
printf '  Backend:       %s (DB: %s | AI: %s | Firebase: %s)\n' "$BACKEND_HEALTH" "$DATABASE_CONNECTED" "$AI_CONFIGURED" "$FIREBASE_CONFIGURED"
printf '  Frontend:      %s\n' "$FRONTEND_HEALTH"
printf '  Safety:        .env, data/, and PostgreSQL untouched.\n'
printf '  Log:           %s\n' "$LOG_FILE"
printf '  Report:        %s\n' "$REPORT_FILE"
printf '================================================================\n'
