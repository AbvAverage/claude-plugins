# Tailscale plugin for Claude

Check, fix, use and manage your Tailscale network (tailnet) by just asking Claude.

| Skill | Ask things like |
|---|---|
| **Tailnet status** | "What's online?" · "Is my laptop up?" · "Any keys expiring?" |
| **Setup & troubleshooting** | "Add my new device" · "My phone can't reach my laptop" · "Names don't resolve in Horus" |
| **Remote access** | "Set up SSH from my phone to my laptop" · "Let me reach my Roku when I'm away" · "Send this file to my phone" |
| **Tailnet admin** | "Turn off key expiry on my laptop" · "Approve the new device" · "Approve my home route" · "Edit my access rules" |

Plus one **connector**: the open-source [`@yawlabs/tailscale-mcp`](https://github.com/YawLabs/tailscale-mcp)
server, pinned to v0.25.1. It lets Claude read and (with your yes) change your tailnet through
Tailscale's official API.

## Safety built in

- **Nothing changes without your yes.** The admin skill shows a change card (what, which
  device, before → after, can it be undone) and waits for you to approve that specific change.
- **Extra prompt on the scary stuff.** Removing a device, deleting a key, or rewriting access
  rules also triggers Claude's own approval prompt.
- **Access-rule edits** are backed up, validated, diffed ("who gains or loses access"), and
  checked so your phone can still reach your laptop before they're applied.
- **Least privilege.** The OAuth client below can't mint new credentials, change user roles, or
  touch billing.
- **No secrets in the plugin.** Credentials live only on your devices, in environment variables
  or a private file.

## What you need

- Tailscale already running on your devices (laptop, phone).
- **Node.js 20.11 or newer** on each device where Claude Code runs:
  - Windows: `winget install OpenJS.NodeJS.LTS`
  - Horus (Alpine): `apk add nodejs npm`
  - Termux: `pkg install nodejs`
- Admin access to your tailnet's admin console (https://console.tailscale.com).

## One-time setup

### 1. Create a tag for the connector

Admin console → **Access controls**. Add this to the policy (or merge the line into an existing
`tagOwners` block), then save:

```json
"tagOwners": {
  "tag:claude": ["autogroup:admin"],
},
```

Tailscale requires a tag on any OAuth client that can manage devices or make auth keys. It's just
a label and doesn't change your existing devices.

### 2. Create an OAuth client

Admin console → **Settings → Trust credentials → + Credential → OAuth**. Describe it as "Claude
Tailscale plugin" and grant:

| Area | Access |
|---|---|
| Devices: Core | Read + Write (add tag `tag:claude`) |
| Devices: Routes | Read + Write |
| Devices: Posture attributes | Read + Write (Tailscale requires it alongside Policy file) |
| Policy file | Read + Write |
| DNS | Read + Write |
| Auth keys | Read + Write (add tag `tag:claude`) |
| Users | Read |
| Logs: Configuration | Read |
| Feature settings | Read |

Generate it and copy the **Client ID** and **Client secret**. The secret is shown only once.

### 3. Save the credentials on each device that runs Claude Code

**Windows laptop** (normal PowerShell):

```powershell
[Environment]::SetEnvironmentVariable('TAILSCALE_OAUTH_CLIENT_ID', '<client id>', 'User')
[Environment]::SetEnvironmentVariable('TAILSCALE_OAUTH_CLIENT_SECRET', '<client secret>', 'User')
```

Then fully quit Claude and reopen it. Closing the window isn't enough: quit from the tray icon,
or run `Stop-Process -Name Claude -Force`.

**Phone, in Horus:** Horus runs Claude Code as a **different user** than its Bare terminal, with
its own home folder (`/home/harness_claude`). A file saved from the Bare terminal lands in *your*
home, where the plugin never looks. So save it from **inside Claude Code**:

1. Open a Claude Code session from the Horus home screen.
2. Type `!` to switch to shell mode, then paste this one line with your two values filled in:
   ```sh
   printf 'TAILSCALE_OAUTH_CLIENT_ID=<client id>\nTAILSCALE_OAUTH_CLIENT_SECRET=<client secret>\n' > ~/.tailscale-plugin.env && chmod 600 ~/.tailscale-plugin.env && awk -F= '{print $1, length($2)}' ~/.tailscale-plugin.env
   ```
3. It should print `TAILSCALE_OAUTH_CLIENT_ID 17` and `TAILSCALE_OAUTH_CLIENT_SECRET 64`.
4. Restart Claude Code (`/exit`, then "Open Claude Code again") so the connector rereads it.

The secret ends up in that Claude Code session's history this way. If that bothers you, delete
the OAuth client afterwards and make a new one.

**Phone, in Termux:** Claude Code and the shell are the same user there, so run the same line in
the normal Termux shell (or create the file with `pkg install nano` and `nano ~/.tailscale-plugin.env`).

The same file also works on Windows, at `C:\Users\<you>\.tailscale-plugin.env`. Environment
variables win if both are set.

## Installing

- **Claude desktop app:** accept the plugin card in chat.
- **Claude Code (laptop, Horus or Termux):** same two commands everywhere:

  ```sh
  claude plugin marketplace add AbvAverage/claude-plugins
  claude plugin install tailscale@abvaverage
  ```

  To update later, run `claude plugin marketplace update abvaverage`, then restart Claude Code.

Then ask: **"check my tailnet"**. The first start downloads the connector (~30 s).

## Where it works

| Where | Status & admin | Setup, troubleshooting, remote-access help |
|---|---|---|
| Claude desktop app on the laptop (the connector runs on the laptop) | ✅ full (plus local ping/netcheck) | ✅ |
| Claude Code on the Windows laptop | ✅ full (plus local ping/netcheck) | ✅ |
| Claude Code in Horus on the phone | ✅ full | ✅ |
| Claude on the web/phone with the laptop's desktop app closed | ⚠️ no connector; falls back to pasted `tailscale status` and admin-console steps | ✅ |

SSH and home-device access depend on the laptop being **awake and connected**. The
troubleshooting skill covers "Run unattended" and the sleep settings.

## Optional settings

Set these as environment variables, or as extra lines in `~/.tailscale-plugin.env`.

| Setting | Default | What it does |
|---|---|---|
| `TAILSCALE_READONLY=1` | off | Connector can only look, never change |
| `TAILSCALE_PROFILE` | `core` | `minimal` = status/devices/audit only · `full` = every tool (97) |
| `TAILSCALE_REQUIRE_APPROVAL` | `1` | Forces Claude's approval prompt on changes that can't be undone |
| `TAILSCALE_LOCAL_CLI` | auto | On when the `tailscale` command exists (the laptop). Adds local ping/netcheck |
| `TAILSCALE_MCP_PACKAGE` | `@yawlabs/tailscale-mcp@0.25.1` | Use a different connector version |
| `TAILSCALE_API_KEY` | none | Use an API key instead of OAuth (expires within 90 days) |

## Troubleshooting the plugin itself

Ask Claude "the tailscale connector isn't working". The troubleshooting skill has an error → fix
table. The usual causes are credentials not saved on that device, Claude not restarted after
saving them, a missing permission on the OAuth client, or Node.js not installed.

Every start writes a short log showing where each credential was found (never the values):
- Windows: `notepad $env:TEMP\tailscale-plugin-launcher.log`
- Horus/Termux: `cat ${TMPDIR:-/tmp}/tailscale-plugin-launcher.log`
