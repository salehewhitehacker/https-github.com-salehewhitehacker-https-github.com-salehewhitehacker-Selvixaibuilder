#!/usr/bin/env bash
set -Eeuo pipefail

# ==============================================================================
# SELVIX AI BUILDER — One-Time AWS Ubuntu VPS CI/CD Setup Helper
# ==============================================================================
# Run this script ONCE on your existing AWS Ubuntu VPS (via Termius or EC2
# Instance Connect) to connect GitHub Actions to your existing server securely.
#
# Safety guarantees:
#   - NEVER modifies or deletes .env (never prints its contents)
#   - NEVER touches PostgreSQL, Nginx, SSL, or your domain config
#   - NEVER deletes or overwrites application files or backups
#   - Creates a dedicated least-privilege Ed25519 deploy keypair for CI only
# ==============================================================================

APP_DIR="${APP_DIR:-/home/ubuntu/selvix}"
SERVICE_NAME="${SERVICE_NAME:-selvix.service}"
DOMAIN="${DOMAIN:-builder.selvixtech.online}"
SSH_PORT="${SSH_PORT:-22}"
KEY_PATH="${KEY_PATH:-$HOME/.ssh/github_actions_selvix}"
DEPLOY_USER="$(whoami)"
if [[ "$SERVICE_NAME" != *.service ]]; then
  SERVICE_NAME="${SERVICE_NAME}.service"
fi

echo "================================================================"
echo " SELVIX AI BUILDER — One-Time CI/CD Setup (Safe / Non-Destructive)"
echo "================================================================"
echo "User:         $DEPLOY_USER"
echo "App dir:      $APP_DIR"
echo "Service:      $SERVICE_NAME"
echo "Domain:       $DOMAIN"
echo "SSH port:     $SSH_PORT"
echo "----------------------------------------------------------------"

# 1. Inspect existing app directory, Git repo, and .env (without reading secrets)
if [[ ! -d "$APP_DIR" ]]; then
  echo "[WARN] APP_DIR '$APP_DIR' does not exist."
  echo "       Re-run with: APP_DIR=/your/actual/path bash deploy/setup-vps-cicd.sh"
  exit 1
fi

if [[ -d "$APP_DIR/.git" ]]; then
  BRANCH="$(git -C "$APP_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'unknown')"
  echo "[OK]   Git repo detected (current branch: $BRANCH)"
  if git -C "$APP_DIR" ls-files --error-unmatch .env >/dev/null 2>&1; then
    echo "[WARN] .env is tracked in Git! Untrack it later with: git -C '$APP_DIR' rm --cached .env"
  fi
else
  echo "[WARN] $APP_DIR is not a Git repository (.git missing)."
fi

if [[ -f "$APP_DIR/.env" ]]; then
  echo "[OK]   .env exists (untouched; permissions: $(stat -c '%a' "$APP_DIR/.env" 2>/dev/null || echo '?'))"
else
  echo "[WARN] No .env found at $APP_DIR/.env"
fi

# 2. Detect existing process manager & sudo permission
DETECTED_PM="unknown"
if command -v pm2 >/dev/null 2>&1 && pm2 describe selvix >/dev/null 2>&1; then
  DETECTED_PM="pm2"
  echo "[OK]   Detected process manager: pm2 (app: selvix)"
elif command -v systemctl >/dev/null 2>&1 && systemctl list-unit-files "$SERVICE_NAME" >/dev/null 2>&1; then
  DETECTED_PM="systemd"
  echo "[OK]   Detected process manager: systemd ($SERVICE_NAME)"
  if sudo -n systemctl reload-or-restart --dry-run "$SERVICE_NAME" >/dev/null 2>&1 || sudo -n -l /bin/systemctl reload-or-restart "$SERVICE_NAME" >/dev/null 2>&1; then
    echo "[OK]   Passwordless sudo check passed."
  else
    echo "[INFO] If CI fails on 'sudo systemctl reload-or-restart $SERVICE_NAME', add this minimal rule via 'sudo visudo -f /etc/sudoers.d/selvix-deploy':"
    SYSTEMCTL_BIN="$(command -v systemctl)"
    echo "       $DEPLOY_USER ALL=(root) NOPASSWD: $SYSTEMCTL_BIN reload-or-restart $SERVICE_NAME, $SYSTEMCTL_BIN is-active $SERVICE_NAME"
    echo "       $DEPLOY_USER ALL=(root) NOPASSWD: /usr/bin/journalctl -u $SERVICE_NAME *"
  fi
elif command -v docker >/dev/null 2>&1 && [[ -f "$APP_DIR/docker-compose.yml" || -f "$APP_DIR/compose.yml" ]]; then
  DETECTED_PM="docker"
  echo "[OK]   Detected process manager: docker"
else
  echo "[WARN] Could not auto-detect pm2/systemd/docker. Check your service name and pass VPS_SERVICE_NAME / VPS_PROCESS_MANAGER."
fi

# 3. Generate dedicated Ed25519 SSH keypair for GitHub Actions (idempotent)
install -m 700 -d "$HOME/.ssh"
touch "$HOME/.ssh/authorized_keys"
chmod 600 "$HOME/.ssh/authorized_keys"

if [[ ! -f "$KEY_PATH" ]]; then
  ssh-keygen -t ed25519 -N "" -C "github-actions-selvix-deploy" -f "$KEY_PATH"
  echo "[OK]   Created dedicated deploy keypair at $KEY_PATH"
else
  echo "[OK]   Reusing existing deploy keypair at $KEY_PATH"
fi

PUB_KEY="$(cat "${KEY_PATH}.pub")"
if ! grep -qxF "$PUB_KEY" "$HOME/.ssh/authorized_keys"; then
  printf '%s\n' "$PUB_KEY" >> "$HOME/.ssh/authorized_keys"
  echo "[OK]   Added deploy public key to $HOME/.ssh/authorized_keys"
else
  echo "[OK]   Deploy public key is already present in $HOME/.ssh/authorized_keys"
fi

# 4. Detect public IP and known_hosts entry
PUBLIC_IP="$(curl -fsS --max-time 5 https://checkip.amazonaws.com 2>/dev/null || echo '<YOUR_VPS_PUBLIC_IP>')"
KNOWN_HOSTS_LINE="$(ssh-keyscan -T 10 -p "$SSH_PORT" -H 127.0.0.1 2>/dev/null || true)"

echo ""
echo "================================================================"
echo " ADD THESE SECRETS IN GITHUB:"
echo " Settings -> Secrets and variables -> Actions -> New repository secret"
echo "================================================================"
echo "VPS_HOST            = $PUBLIC_IP"
echo "VPS_USER            = $DEPLOY_USER"
echo "VPS_PORT            = $SSH_PORT"
echo "VPS_APP_DIR         = $APP_DIR"
echo "VPS_SERVICE_NAME    = $SERVICE_NAME"
echo "VPS_PROCESS_MANAGER = $DETECTED_PM"
echo "VPS_DOMAIN          = $DOMAIN"
echo ""
echo "For VPS_SSH_KEY, run this command privately and copy ALL lines (BEGIN through END):"
echo "  cat $KEY_PATH"
echo ""
echo "For VPS_KNOWN_HOSTS (recommended for strict host-key pinning), run on your computer or VPS:"
echo "  ssh-keyscan -p $SSH_PORT -H $PUBLIC_IP"
if [[ -n "$KNOWN_HOSTS_LINE" ]]; then
  echo "  (Verified local sshd responds on port $SSH_PORT.)"
fi
echo ""
echo "Optional notification webhook:"
echo "  DEPLOY_NOTIFY_WEBHOOK_URL = <Slack/Discord/generic webhook URL>"
echo "================================================================"
echo "Note: Remember to check AWS EC2 Security Group allows inbound TCP/$SSH_PORT for GitHub Actions runners."
