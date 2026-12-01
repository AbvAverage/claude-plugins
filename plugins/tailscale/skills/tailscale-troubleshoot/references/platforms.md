# Per-device setup and quirks

## Windows 11 laptop

**Install / sign in**
- Download from https://tailscale.com/download/windows, or in PowerShell:
  `winget install --id tailscale.tailscale -e`
- Sign in from the tray icon with the same account as the phone.

**Useful checks (PowerShell, no admin needed)**
```powershell
tailscale status            # this machine + peers it can see
tailscale ip -4             # this laptop's 100.x address
tailscale ping <device>     # direct vs relayed path to another device
tailscale netcheck          # NAT type, relay latency
Get-Service Tailscale       # is the background service running?
```

**Keep it reachable while away**
- **Run unattended:** turn this on in the tray icon menu (under Preferences in current versions).
  Tailscale then stays connected even when no one is signed in to Windows.
- **Sleep:** a sleeping laptop is offline. Settings → System → Power & battery → Screen, sleep &
  hibernate timeouts → "When plugged in, put my device to sleep after" → **Never**.
  Command version (ask first): `powercfg /change standby-timeout-ac 0`
- **Lid:** to keep it awake with the lid closed while plugged in (ask first):
  ```powershell
  powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
  powercfg /setactive SCHEME_CURRENT
  ```
- **Restart Tailscale** (admin PowerShell, ask first): `Restart-Service Tailscale`

**Firewall:** open only the port needed, and only to Tailscale addresses (admin, ask first):
```powershell
New-NetFirewallRule -DisplayName "Tailscale: <service> (<port>)" -Direction Inbound `
  -Protocol TCP -LocalPort <port> -RemoteAddress 100.64.0.0/10 -Action Allow
```
A service bound to `127.0.0.1`/`localhost` is unreachable from other devices no matter what the
firewall says. It has to listen on `0.0.0.0` or on the laptop's 100.x address.

## Samsung Android phone (Galaxy, One UI)

**Install / sign in:** Play Store → Tailscale → sign in → accept the VPN prompt.

**Keep it connected**
- **Always-on VPN:** Settings → Connections → More connection settings → VPN → gear icon next
  to Tailscale → turn on **Always-on VPN**.
- **Battery:** Settings → Apps → Tailscale → Battery → **Unrestricted**.
- **One VPN at a time:** Android runs only one VPN. Other VPN apps, VPN-style ad blockers and
  Samsung's Secure Wi-Fi knock Tailscale off.
- **Private DNS:** if tailnet names stop resolving, check Settings → Connections → More
  connection settings → Private DNS. A custom provider there can override Tailscale's MagicDNS;
  try **Automatic**.

**Taildrop / device list:** the app's main screen lists devices with online dots and 100.x IPs.

## Horus (Alpine) and Termux on the phone

Neither runs its own Tailscale. Both ride the **Android app's VPN**, so the Android app must be
connected for anything in Horus or Termux to reach the tailnet.

**Horus has two users:** the Bare terminal runs as the user's own account, but Claude Code sessions
run as `harness_claude` with home `/home/harness_claude`. Anything Claude Code must read from `~`
(like `~/.tailscale-plugin.env`) has to be written from inside Claude Code (`!` shell mode). Also,
`claude` isn't on the Bare terminal's PATH: Claude Code is started from the Horus home screen.

**Tools for testing**
```sh
# Horus (Alpine)
apk add openssh-client netcat-openbsd curl bind-tools
# Termux
pkg install openssh netcat-openbsd curl dnsutils
```

**Testing a port** (ping may not work inside these apps; test the real port instead):
```sh
nc -vz 100.x.y.z 22        # "succeeded/open" = reachable
```

**DNS / MagicDNS names**
- Short names like `laptop` need Tailscale's resolver. Horus and Termux often use a fixed
  public DNS server instead, so names fail while 100.x IPs work.
- Simplest fix: use the 100.x IP, or the full `name.<tailnet>.ts.net` name.
- To make names work, point the resolver at Tailscale's DNS, `100.100.100.100`. This is reachable
  while the Android app is connected. **This is a change, so ask first.**
  - Horus: add `nameserver 100.100.100.100` as the first line of `/etc/resolv.conf`
  - Termux: same line at the top of `$PREFIX/etc/resolv.conf`
  - If the app rewrites the file on restart, use the IP or an `/etc/hosts` entry instead.

## Any Linux machine

```sh
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
sudo tailscale set --accept-routes   # needed on Linux to use subnet routes (home devices)
```

## Key expiry

Devices must re-authenticate when their node key expires (180 days by default). For always-on
devices like the laptop, turning key expiry off avoids surprise lockouts. Do that through
`tailnet-admin`, which shows the change first. Trade-off: a lost or stolen device stays trusted
until someone removes it.
