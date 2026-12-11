# Jode

A customized, personal fork of [T3 Code](https://github.com/pingdotgg/t3code) — an open-source control plane for coding agents (Claude Code, Codex, OpenCode, Cursor, Grok Build, Kiro, Pi, and any ACP agent).

> **Notice:** Jode is an unofficial, independent fork licensed under MIT and is not affiliated with or endorsed by T3 Tools, Inc.

## Custom Features in Jode

- **Persistent Non-Blocking Questions Drawer (`Cmd/Ctrl+Shift+Q`)**: A dedicated, resizable right-edge drawer that stays mounted across threads and environments. Stays closed out of the way, lights up with a high-contrast badge + toast when questions arrive, and surfaces both non-blocking async questions (`Working`) and blocking provider prompts (`Waiting`) with `Open` / `History` tabs.
- **Non-blocking Agent Question MCP Tools (`jode_ask_question`, `jode_check_questions`)**: Agents can queue clarifying questions without pausing their turn or blocking subagents. Answering automatically steers into an active turn (or queues/starts a turn if idle).
- **1-Paste Remote VPS Bootstrap**: Cloud-agnostic setup script ([`scripts/vps-bootstrap.sh`](./scripts/vps-bootstrap.sh)) and guide ([`docs/user/remote-vps.md`](./docs/user/remote-vps.md)) for Hetzner Cloud, DigitalOcean, Vultr, Linode, or AWS EC2.

## Quick Start (Run From Source)

### 1. Prerequisites

Install [Vite+](https://viteplus.dev/guide/) (`vp`, which manages the pinned Node version from `package.json`), or use `pnpm`:

```sh
curl -fsSL https://vite.plus | bash
```

You also need at least one coding agent CLI installed and signed in on your machine (for example, `claude auth login` for Claude Code or `codex login` for Codex CLI).

### 2. Clone & Install

```sh
git clone https://github.com/jholiga/jode.git
cd jode
vp i        # or: pnpm install
```

### 3. Run Locally

**Web UI + Server (recommended for day-to-day use):**

```sh
vp run dev        # or: pnpm run dev
```

Open the pairing URL printed in your terminal (the bare origin won't authenticate a fresh browser session).

**Desktop App (Electron):**

```sh
vp run dev:desktop    # or: pnpm run dev:desktop
```

**Share over Tailscale (access from phone or another machine):**

```sh
vp run dev --share
```

### 4. Build Desktop Installers (Optional)

Unsigned local desktop artifacts output to `release/`:

```sh
vp run dist:desktop:dmg      # macOS
vp run dist:desktop:linux    # Linux AppImage
vp run dist:desktop:win      # Windows NSIS
```

## Running on a Remote VPS

To spin up a dedicated Ubuntu 24.04 VPS (Hetzner, DigitalOcean, Vultr, Linode, AWS EC2, etc.) and steer agents remotely:

```sh
curl -fsSL https://raw.githubusercontent.com/jholiga/jode/main/scripts/vps-bootstrap.sh | bash
```

See [`docs/user/remote-vps.md`](./docs/user/remote-vps.md) for provider recommendations, SSH setup, Tailscale HTTPS, and thread handoff.

## Syncing With Upstream

```sh
git remote add upstream https://github.com/pingdotgg/t3code.git   # one-time
git fetch upstream main
git merge upstream/main
```

## License

MIT License — see [LICENSE](./LICENSE).
