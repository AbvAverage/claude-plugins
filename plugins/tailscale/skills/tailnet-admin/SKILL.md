---
name: tailnet-admin
description: >
  This skill should be used when the user wants to change their Tailscale tailnet: "approve a
  device", "remove a device from tailscale", "rename a device", "disable key expiry", "turn off
  key expiry on my laptop", "expire a device", "approve subnet routes", "make an auth key",
  "delete an auth key", "edit access rules", "change the ACL", "turn on MagicDNS", or "tag a
  device". Every change is shown first and done only after the user says yes.
metadata:
  version: "0.1.0"
---

# Tailnet admin (confirm-first)

Make changes to the user's tailnet through the Tailscale connector. **The user requires complete
confirmation before anything is changed.** No change happens on a guess, an implied yes, or an
earlier approval for a different change.

## The confirm-first protocol (every change, no exceptions)

1. **Read the current state** with read tools (`tailscale_list_devices`, `tailscale_get_device`,
   `tailscale_get_device_routes`, `tailscale_get_acl`, `tailscale_list_keys`,
   `tailscale_get_dns_preferences`). Match the device by name **and** confirm its 100.x IP and OS,
   so there's no wrong-device mistake.
2. **Show a change card** and stop:
   ```
   Change:  Turn off key expiry
   Device:  laptop · 100.x.y.z · Windows
   Now:     key expires Dec 14
   After:   key never expires
   Undo:    yes, can be turned back on anytime
   Heads-up: (only if relevant, e.g. "this is the device you SSH through")
   Go ahead? (yes / no)
   ```
3. **Wait for an explicit yes** in the user's next message. "ok", "do it" and "yes" count.
   Questions, "maybe", silence, or "yes" to a different card don't. For several changes, number
   them in one card. Do only the ones the user approves, e.g. "yes to 1 and 3".
4. **Make exactly that change,** nothing extra. For irreversible steps (remove a device, delete a
   key, update access rules), Claude's own approval prompt also appears. Tell the user to expect
   it.
5. **Verify** by re-reading the state, then report in one line: "Done. Laptop key expiry is off
   (verified)."

If a call fails, report the error plainly and don't retry with a different approach without a
new yes. A **403 / insufficient scope** means the OAuth client lacks that permission. Name it,
then point to the troubleshoot skill's `references/connector-setup.md`.

## Operations

| Task | Tool(s) | Watch out for |
|---|---|---|
| Approve a new device | `tailscale_authorize_device` | Confirm it's really theirs (name, OS, when it appeared) |
| Rename | `tailscale_rename_device` | SSH configs and bookmarks that use the old name break |
| Key expiry off/on | `tailscale_update_device_key` (`keyExpiryDisabled`) | Off is good for the always-on laptop. Trade-off: a stolen device stays trusted until removed |
| Force re-login | `tailscale_expire_device` | Device drops off until someone logs in on it. Never do this to the device the session runs through |
| Remove a device | `tailscale_delete_device` | **Irreversible**. The device must sign in again. Warn if it's the laptop (SSH and subnet router stop) |
| Approve subnet routes | `tailscale_get_device_routes` → `tailscale_set_device_routes` | The set call **replaces** the enabled list. Include routes that are already enabled |
| Tags | `tailscale_set_device_tags` | Tagging a personal device changes its owner to the tag: user-based rules stop applying and Taildrop to it stops. Usually not wanted for the laptop or phone |
| Auth key for a new device | `tailscale_create_key` | See "Auth keys" below |
| Delete an auth key | `tailscale_delete_key` | **Irreversible**. Never delete the credential the connector itself uses |
| MagicDNS / DNS | `tailscale_get_dns_preferences` → `tailscale_set_dns_preferences` (others: nameservers, search paths) | DNS changes affect every device at once |
| Access rules | see `references/access-rules.md` | Can lock every device out. Always back up first and diff |

**Not available through this connector,** so give admin-console steps instead: user roles,
inviting users, tailnet-wide settings such as device approval and the default key-expiry
period, and billing.

## Auth keys

- Prefer signing in interactively on personal devices (phone, laptop). A device joined with this
  connector's auth key becomes a **tagged device** (`tag:claude`), not "owned" by the user.
  That's fine for a server or gadget, but Taildrop and user-based rules won't apply to it.
- When a key is wanted, propose safe settings on the card: single-use, not ephemeral,
  pre-approved, expires in 1 day, tag `tag:claude`.
- Show the key **once**, in the reply, and tell the user to use it right away. Never write it to a
  file, memory, or notes.

## Without the connector

If the connector isn't available (e.g. the laptop's desktop app is closed), give the admin-console
path instead: https://console.tailscale.com/admin/machines → device's ⋯ menu → Approve / Edit
machine name / Disable key expiry / Edit route settings / Remove. Access rules are under Access
controls, DNS under DNS. The same confirm-first card still applies before giving the steps for
anything destructive.

## Never

- Change anything without a yes for that specific change.
- Remove, expire, or retag the laptop, or the device the user is connected through, without an
  explicit warning on the card.
- Print, store, or ask for API keys, OAuth secrets or auth keys (except showing a newly created
  auth key once).
- Touch users, roles, billing or OAuth clients.
