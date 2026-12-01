---
name: tailscale-troubleshoot
description: >
  This skill should be used when the user asks to "add a device to tailscale", "set up
  tailscale on" a laptop, phone, Horus or Termux, says "tailscale won't connect", "can't reach
  my laptop", "my phone can't see my laptop", "MagicDNS isn't working", "tailscale keeps
  disconnecting", "device needs reauthentication", "key expired", or when the Tailscale
  connector in this plugin fails to start, sign in, or reach the API.
metadata:
  version: "0.1.0"
---

# Tailscale setup & troubleshooting

Help get devices onto the tailnet and fix connection problems. The user's setup is a
**Windows 11 laptop** and a **Samsung Android phone**. On the phone, the official Tailscale app
provides the VPN, and Claude Code runs inside **Horus** (an Alpine Linux workspace app). The user
sometimes uses **Termux** as well.

## Command conventions

- **Laptop:** PowerShell. Mark commands that need "Run as administrator".
- **Phone shell:** write the **Horus (Alpine, `apk`)** version first, then a **Termux (`pkg`)**
  version right under it.
- **Phone settings:** give exact Samsung One UI menu paths.
- **Ask before changing anything.** Before running any command yourself that installs
  software, restarts a service, or changes firewall, registry, power or network settings, show
  the command and wait for a clear yes. Read-only checks (`tailscale status`, `ping`,
  `ipconfig`, `Get-Service`) can run without asking.

## Workflow

1. **Pin down the symptom.** Get three things: which device, what the user tried (an app, SSH, a
   web page, a name or an IP), and what happened (timeout, "could not resolve", refused).
2. **Check the tailnet first.** Use the `tailnet-status` approach to see whether both devices are
   online and authorized, and whether keys are current. Most problems are a device that is
   offline, asleep, logged out, expired, or waiting for approval.
3. **Walk the layers in order** and stop at the first failure:
   1. **Tailscale up on both ends?** Check the Android app is connected and the laptop tray icon
      shows "Connected".
   2. **Can the devices see each other?** Run `tailscale ping <device>` on the laptop. On the
      phone, open the Android app's device list.
   3. **Name or IP?** Retry with the 100.x IP. If the IP works but the name fails, it's DNS (see
      MagicDNS below).
   4. **Port open?** If the device answers but the service doesn't, check that the service is
      running, that it listens on more than localhost, that Windows Firewall allows it, and that
      the device's "Block incoming connections" setting is off.
   5. **Access rules?** A custom policy can block traffic. Use `tailscale_preview_acl` (or read
      the policy with `tailscale_get_acl`) to check whether the phone may reach that device and
      port. The default policy allows everything.
4. **Fix and confirm.** Apply the smallest fix, then re-test the exact thing that failed.

Read `references/platforms.md` for per-device install steps and known quirks: Windows sleep and
"Run unattended", Android Always-on VPN and battery settings, Horus/Termux networking and DNS.

## Common causes, fastest checks first

| Symptom | Likely cause | Fix |
|---|---|---|
| Laptop shows offline | Asleep, logged out of Tailscale, or service stopped | Wake it. Turn on "Run unattended" and set sleep to Never while plugged in. In admin PowerShell: `Restart-Service Tailscale` |
| Phone drops off the tailnet | Android killed the VPN, or another VPN took over | Turn on Always-on VPN for Tailscale, set Tailscale's battery use to Unrestricted, and turn off other VPN or ad-block apps (Android allows one VPN at a time) |
| "Expired" / asks to log in again | Node key expired (default 180 days) | Log in again on that device. Offer to turn off key expiry for always-on devices (via `tailnet-admin`, which confirms first) |
| New device never appears | Signed in to a different account, or waiting for approval | Check the account in the app. Approve it via `tailnet-admin` |
| Name doesn't resolve, IP works | MagicDNS off, or Horus/Termux not using Tailscale's DNS | Check MagicDNS in the admin DNS page (`tailscale_get_dns_preferences`). In Horus/Termux, use the IP or the full `name.<tailnet>.ts.net` name. See `references/platforms.md` |
| Works but slow | Traffic relayed through DERP | Run `tailscale netcheck` on the laptop. Often a strict router or mobile-carrier NAT. It still works, just slower |
| `ping` fails from Horus but other things work | Horus may not allow ICMP ping | Test the real port instead: `nc -vz <ip> <port>` |

## When this plugin's connector itself fails

Read `references/connector-setup.md`. Quick map:

- **"No Tailscale credentials found"**: credentials aren't set yet. Follow the setup guide.
- **401 / "invalid client"**: the OAuth client ID or secret is wrong or was deleted. Make a new one.
- **403 / "insufficient scope"**: the OAuth client is missing a permission. Name the scope it
  needs; the guide has the list.
- **"fetch failed", "ENOTFOUND", or a proxy 403 on api.tailscale.com**: this session has no
  internet path to Tailscale. That happens when the connector runs somewhere without internet
  access, such as a cloud workspace. Use the desktop app or Claude Code on the laptop, Claude Code
  in Horus, or paste `tailscale status` output instead.
- **"Could not start npx"**: Node.js 20.11+ isn't installed on that machine.
- **Slow or timed out on first use**: the connector downloads itself the first time. Restart the
  session and try again.

## Rules

- Never ask the user to paste an API key, OAuth secret or auth key into the chat. Tell them where
  to put it instead (environment variable or `~/.tailscale-plugin.env`).
- Don't suggest disabling Windows Firewall entirely. Open only the port that's needed, limited to
  Tailscale addresses (`100.64.0.0/10`).
- Hand off to `tailnet-admin` for any change to the tailnet itself.
