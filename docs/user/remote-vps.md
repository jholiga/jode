# Running Jode on a Remote VPS

Jode inherits T3 Code's remote-first architecture: your agents, terminals, Git worktrees, and dev servers run directly on a remote Linux VM while you steer them from your laptop, browser, or phone.

## Easiest Cloud Providers (Ranked)

You are **not** tied to AWS. For a personal agent box, simpler VPS providers boot faster and cost less with zero IAM/VPC setup:

| Provider           | Starting spec              | Setup friction                   | Best for                                             |
| ------------------ | -------------------------- | -------------------------------- | ---------------------------------------------------- |
| **Hetzner Cloud**  | 4 vCPU / 8 GB RAM (~$7/mo) | Paste cloud-init, click Create   | Best price/performance, 20-second boot               |
| **DigitalOcean**   | 2–4 vCPU / 4–8 GB RAM      | Paste User Data, click Create    | Dead-simple UI & snapshots                           |
| **Vultr / Linode** | 2–4 vCPU / 4–8 GB RAM      | Paste User Data                  | Broad regional availability                          |
| **AWS EC2**        | `t3.large` / `c7g.large`   | Paste User Data + allow SSH (22) | If you already live in AWS / need private VPC access |

> **Recommended minimum:** Ubuntu 24.04 LTS, 4 GB+ RAM (8 GB+ if running multiple subagents + dev servers + headless browser), 40 GB+ SSD.

## 1-Paste Bootstrap

Paste this into your provider's **Cloud-Init / User Data** box when creating an Ubuntu 24.04 VM, or run it right after SSHing in:

```bash
curl -fsSL https://raw.githubusercontent.com/jholiga/jode/main/scripts/vps-bootstrap.sh | bash
```

Optional environment flags:

- `INSTALL_TAILSCALE=1` (default `1`) — installs Tailscale for private HTTPS access
- `INSTALL_CLAUDE_CODE=1` (default `1`) — installs Claude Code CLI
- `INSTALL_CODEX=1` (default `0`) — installs OpenAI Codex CLI

## Connecting to Your VPS

### Option 1: Desktop-Managed SSH (Recommended)

1. Open **Settings → Environments → Add environment → SSH**.
2. Enter `ubuntu@<your-vps-ip>` (or an alias from `~/.ssh/config`).
3. Jode automatically installs/reuses the runtime on the host, connects over SSH, and forwards ports transparently.

### Option 2: Tailscale HTTPS (Phone + Browser + Desktop)

1. On the VPS: `sudo tailscale up`
2. Enable MagicDNS + HTTPS certificates in your Tailscale admin console.
3. Run `vp run dev --share` (or `t3 serve --tailscale-serve`) and open the printed pairing link.

### Moving an Active Thread to Your VPS

Once your VPS is linked (**Settings → Environments → Linked environments**), you can hand off any idle thread—including conversation history, unpushed commits, and uncommitted edits—via the thread menu (**Continue on another machine**) or simply tell your agent _"move this to my VPS"_.
