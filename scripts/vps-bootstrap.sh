#!/usr/bin/env bash
# Jode — Cloud-agnostic Ubuntu/Debian VPS bootstrap script
# Works on Hetzner Cloud, DigitalOcean, Vultr, Linode, AWS EC2, GCP, or any Linux VM.
#
# Usage (SSH or cloud-init user-data):
#   curl -fsSL https://raw.githubusercontent.com/jholiga/jode/main/scripts/vps-bootstrap.sh | bash
#
# Optional env vars:
#   JODE_REPO=https://github.com/jholiga/jode.git
#   JODE_DIR=$HOME/jode
#   JODE_CONNECT_EMAIL=you@example.com   # auto-request T3 Connect approval without interactive login
#   INSTALL_TAILSCALE=1                  # install Tailscale for private HTTPS access
#   INSTALL_CLAUDE_CODE=1                # install Claude Code CLI
#   INSTALL_CODEX=1                      # install OpenAI Codex CLI

set -euo pipefail

JODE_REPO="${JODE_REPO:-https://github.com/jholiga/jode.git}"
JODE_DIR="${JODE_DIR:-$HOME/jode}"
INSTALL_TAILSCALE="${INSTALL_TAILSCALE:-1}"
INSTALL_CLAUDE_CODE="${INSTALL_CLAUDE_CODE:-1}"
INSTALL_CODEX="${INSTALL_CODEX:-0}"

log() {
  printf '\n\033[1;34m[jode-vps]\033[0m %s\n' "$*"
}

if [[ "$(id -u)" -eq 0 ]]; then
  SUDO=""
else
  SUDO="sudo"
fi

log "Installing system prerequisites (git, curl, build-essential, tmux, ripgrep)..."
$SUDO apt-get update -qq
$SUDO apt-get install -y -qq ca-certificates curl git build-essential ripgrep tmux unzip jq

if ! command -v vp >/dev/null 2>&1; then
  log "Installing Vite+ (vp + pinned Node)..."
  curl -fsSL https://vite.plus | bash
  export PATH="$HOME/.vite-plus/bin:$HOME/.local/bin:$PATH"
fi

if [[ "$INSTALL_TAILSCALE" == "1" ]] && ! command -v tailscale >/dev/null 2>&1; then
  log "Installing Tailscale..."
  curl -fsSL https://tailscale.com/install.sh | sh
fi

if [[ "$INSTALL_CLAUDE_CODE" == "1" ]] && ! command -v claude >/dev/null 2>&1; then
  log "Installing Claude Code CLI..."
  curl -fsSL https://claude.ai/install.sh | bash || true
fi

if [[ "$INSTALL_CODEX" == "1" ]] && ! command -v codex >/dev/null 2>&1; then
  log "Installing Codex CLI..."
  npm install -g @openai/codex || true
fi

if [[ -d "$JODE_DIR/.git" ]]; then
  log "Updating existing Jode checkout in $JODE_DIR..."
  git -C "$JODE_DIR" pull --ff-only
else
  log "Cloning Jode into $JODE_DIR..."
  git clone --depth=1 "$JODE_REPO" "$JODE_DIR"
fi

log "Installing dependencies..."
cd "$JODE_DIR"
vp i

cat <<EOF

====================================================================
  Jode VPS bootstrap complete!
====================================================================

Next steps:

  1. Sign in to your coding agent(s) on this VPS:
       claude auth login      # Claude Code
       codex login            # Codex (if installed)

  2. Connect from your desktop/phone (pick one):

     Option A — Desktop SSH (easiest, zero port config):
       In Jode Desktop: Settings -> Environments -> Add environment -> SSH
       Enter: $(whoami)@$(curl -fsS --max-time 3 https://ifconfig.me 2>/dev/null || hostname -I | awk '{print $1}')

     Option B — Tailscale HTTPS (private mesh, great for phone/web):
       sudo tailscale up
       cd $JODE_DIR && vp run dev --share

     Option C — Headless server + pairing link:
       cd $JODE_DIR && vp run dev

EOF
