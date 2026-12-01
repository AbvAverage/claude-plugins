---
name: tailscale-remote-access
description: >
  This skill should be used when the user wants to reach one device from another over
  Tailscale, for example "ssh into my laptop from my phone", "get a terminal on my laptop
  remotely", "reach my Roku / home devices when I'm away", "set up a subnet router", "access my
  home network over tailscale", "send a file to my laptop/phone", "taildrop", or "copy files
  between phone and laptop".
metadata:
  version: "0.1.0"
---

# Remote access over Tailscale

Get the user from the **phone** (Android Tailscale app, with Claude Code in Horus and sometimes
Termux) to the **Windows 11 laptop** and the home network behind it. The user wants three things:

| Goal | Approach | Details |
|---|---|---|
| Terminal on the laptop | Windows OpenSSH Server over the tailnet. Tailscale's own SSH server doesn't run on Windows | `references/ssh-windows.md` |
| Home devices that can't run Tailscale (Roku TV, handheld, router page) | Laptop as a **subnet router** for the home LAN | `references/home-devices.md` |
| Move files phone ↔ laptop | **Taildrop** (built into Tailscale), or `scp` once SSH works | `references/taildrop.md` |

Read the matching reference before giving steps. Don't recite all three at once.

## Workflow

1. **Check both ends are on the tailnet.** Use the `tailnet-status` approach to confirm the laptop
   and phone are online. Note the laptop's short name and its 100.x IP; every command below needs
   them. If either is offline, fix that first with `tailscale-troubleshoot`.
2. **Find what's already set up.** If Claude Code is running on the laptop, run read-only checks
   first, e.g. `Get-Service sshd`, `tailscale status`, `ipconfig`. Otherwise ask the user to run
   them and paste the output.
3. **Give steps one device at a time,** and say which device each block runs on:
   - **Laptop:** PowerShell. Say when it must be "Run as administrator".
   - **Phone:** Horus (Alpine, `apk`) version first, then the Termux (`pkg`) version right under it.
4. **Ask before changing anything.** Before running any command yourself that installs software,
   starts or changes a service, edits the registry or firewall, or advertises routes, show it and
   wait for a clear yes. Changes to the tailnet itself, like approving the subnet route or turning
   off the laptop's key expiry, go through `tailnet-admin`, which has its own confirm step.
5. **Test the real thing.** End each setup with a concrete test from the phone, e.g.
   `ssh laptop`, `nc -vz 192.168.1.x 8060`, or sending a test file. Confirm the result before
   calling it done.

## Always-true caveats to mention once

- The laptop is the doorway. If it's asleep, off, or signed out of Tailscale, SSH and home-device
  access stop. Point to "Run unattended" and the sleep settings in the troubleshoot skill's
  `references/platforms.md`.
- Limit new firewall rules to Tailscale addresses (`-RemoteAddress 100.64.0.0/10`) so nothing is
  exposed to the wider Wi-Fi or internet.
- Public keys (`.pub`) are fine to paste in chat. Private keys, passwords, auth keys and OAuth
  secrets never are.
