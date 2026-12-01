---
name: tailnet-status
description: >
  This skill should be used when the user asks "what's on my tailnet", "what's online",
  "is my laptop online", "check tailscale", "tailnet status", "which devices are offline",
  "any tailscale keys expiring", "can my phone reach my laptop", or wants a quick health
  check of their Tailscale network. Read-only: it never changes anything.
metadata:
  version: "0.1.0"
---

# Tailnet status

Give a fast, read-only health check of the user's Tailscale network (tailnet). Never change
anything here. If the user wants a fix that changes the tailnet (approve, rename, remove,
disable key expiry, approve routes), hand off to the `tailnet-admin` skill.

## 1. Get the device list

Pick the first source that works:

1. **Tailscale connector** (tools named like `tailscale_list_devices`). Call
   `tailscale_list_devices` with the default fields. Add `fields: "all"` only when routes or
   connection paths matter (subnet routers, "why is it slow").
2. **Local CLI** when a shell on a machine running Tailscale is available (Claude Code on the
   Windows laptop): run `tailscale status --json`. If the connector exposes
   `tailscale_local_status`, prefer that.
3. **Ask the user.** Neither works in a cloud session that can't reach Tailscale's API, or on
   the phone, where the Android app has no CLI. Ask the user to run `tailscale status` in
   PowerShell on the laptop and paste the output. Or ask for a screenshot of the device list
   from the admin console (https://console.tailscale.com/admin/machines) or the Android app.

If the connector errors on credentials, sign-in or permissions (401/403), say so plainly in one
line. Point to the connector setup guide in the `tailscale-troubleshoot` skill
(`references/connector-setup.md`), then fall back to source 2 or 3.

## 2. Work out each device's state

From the API fields:

- **Online**: `connectedToControl: true`. When online, `lastSeen` is missing; that means
  "online now", not "never seen".
- **Offline**: `connectedToControl: false`. Report how long ago `lastSeen` was.
- **Key expiry**: if `keyExpiryDisabled` is false, compare `expires` to now. Flag anything
  expiring within 14 days, or already expired (the device drops off until someone re-logs it in).
- **Needs approval**: `authorized: false`.
- **Update available**: `updateAvailable: true`. Mention `clientVersion`.
- **Subnet routes** (with `fields: "all"`): a route in `advertisedRoutes` but missing from
  `enabledRoutes` is waiting for approval.
- **Blocks incoming**: `blocksIncomingConnections: true` means other devices can't connect to it
  (the "Block incoming connections" setting is on).

Show times in the user's local time zone (America/New_York unless told otherwise), as plain
phrases: "2 h ago", "expires Dec 14".

## 3. Report

Lead with a one-line verdict, e.g. "4 devices, 3 online. Laptop key expires in 6 days."
Then a compact table, online devices first:

| Device | Status | Tailscale IP | Last seen | Key | Notes |
|---|---|---|---|---|---|

- Use the device's short name (the part before the first dot) and its 100.x IPv4 address.
- Put problems in **Notes**: "needs approval", "update available", "route waiting for approval",
  "blocks incoming".
- End with at most two suggested next steps, only when something is wrong. Example: "Want me to
  turn off key expiry on the laptop? (tailnet-admin will show the change first.)"

## Reachability questions

For "can my phone reach my laptop" or "why is it slow":

- If `tailscale_ping` (or the `tailscale ping <device>` CLI) is available on the laptop, ping the
  other device. Report whether the path is **direct** (good) or **via DERP relay** (works, but
  slower). Relayed paths usually mean a strict NAT or firewall; `tailscale_netcheck` or
  `tailscale netcheck` shows the NAT type.
- If both devices are online but a service doesn't answer, the problem is the service, firewall
  or sleep settings, not Tailscale. Hand off to `tailscale-troubleshoot` or
  `tailscale-remote-access`.

## Rules

- Read-only. Do not call any tool that authorizes, renames, deletes, expires, sets routes, edits
  access rules, or creates keys.
- Never print API keys, OAuth secrets or auth keys, even partly.
- Keep it short. The user is often checking from a phone.
