# Chris's Claude plugins

| Plugin | What it does |
|---|---|
| [**tailscale**](plugins/tailscale) | Check, fix, use and manage a Tailscale tailnet: device status, setup and troubleshooting, phone-to-laptop remote access (SSH, home devices, Taildrop), and confirm-first tailnet admin |

## Install

**Claude Code** (Windows, Linux, Horus, Termux):

```sh
claude plugin marketplace add AbvAverage/claude-plugins
claude plugin install tailscale@abvaverage
```

Or, inside a Claude Code session:

```
/plugin marketplace add AbvAverage/claude-plugins
/plugin install tailscale@abvaverage
```

**Update later:** `claude plugin marketplace update abvaverage`, then restart Claude Code.

**Claude desktop app:** install the plugin file Claude gives you in chat (accept the plugin card).

Each plugin's own README covers its one-time setup. For Tailscale, that's
[plugins/tailscale/README.md](plugins/tailscale/README.md).

No passwords, keys or secrets live in this repo. Credentials stay on your own devices.
