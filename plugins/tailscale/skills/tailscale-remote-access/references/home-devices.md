# Reaching home devices through the laptop (subnet router)

Devices that can't run Tailscale (Roku TV, a handheld, the router's admin page, a printer) stay
on the home Wi-Fi. The laptop **advertises the home network** to the tailnet. The phone can then
reach those devices by their normal 192.168.x addresses from anywhere, as long as the laptop is
on, awake, and connected.

## 1. Find the home network range (laptop, PowerShell)

```powershell
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.InterfaceAlias -notmatch 'Tailscale|Loopback' -and $_.PrefixOrigin -eq 'Dhcp' } |
  Select-Object InterfaceAlias, IPAddress, PrefixLength
```
Example: `192.168.1.23` with prefix `24` → the range is **`192.168.1.0/24`**. Replace the last
number with 0 and keep the `/24`.

## 2. Let Windows forward traffic (admin PowerShell, ask first, needs a restart)

Tailscale's docs require IP forwarding to be on before a Windows machine advertises routes:
```powershell
Set-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters' -Name IPEnableRouter -Value 1
# then restart the laptop
```

## 3. Advertise the range (laptop, PowerShell, ask first)

```powershell
tailscale set --advertise-routes=192.168.1.0/24
```
Use `tailscale set`, not `tailscale up`: `set` changes only this one setting.

## 4. Approve the route (tailnet change → `tailnet-admin`)

The route does nothing until it's approved. Hand off to `tailnet-admin` (it uses
`tailscale_set_device_routes` and confirms first). Or do it by hand: admin console → Machines →
laptop (it shows a "Subnets" badge) → ⋯ → Edit route settings → tick the range → Save.

Also recommend turning off key expiry on the laptop through `tailnet-admin`. If the laptop's key
expires, every home device becomes unreachable at once.

## 5. Phone side

Android accepts subnet routes automatically; nothing to set. (Linux machines would need
`tailscale set --accept-routes`.) The default access policy allows this traffic. If the tailnet has
a custom policy, check it allows the phone to reach `192.168.1.0/24`
(`tailscale_preview_acl` / `tailscale_get_acl`).

## 6. Test from the phone, away from home Wi-Fi (switch to mobile data)

```sh
# Horus (Alpine): apk add netcat-openbsd curl   |   Termux: pkg install netcat-openbsd curl
nc -vz 192.168.1.50 8060                          # Roku's control port
curl -s http://192.168.1.50:8060/query/device-info | head
```
Roku specifics: find its IP under Settings → Network → About. Port **8060** is Roku's
control/remote API. The developer installer page (for sideloading a channel) is on port **80**,
`http://<roku-ip>`.

For other devices, get their IPs from the router's connected-devices list. Giving them a reserved
(fixed) IP in the router keeps the addresses from changing.

## Gotchas

- **Laptop is the single doorway:** asleep, off or signed out means no home access.
- **Same-range clash:** if a network the phone is on away from home uses the same range (e.g.
  another `192.168.1.x` Wi-Fi), traffic can go to the wrong place. Mobile data avoids this.
- **At home** the phone reaches these devices directly over Wi-Fi anyway. The router matters
  when away.
- **To undo:** `tailscale set --advertise-routes=` (empty) on the laptop, then remove the
  approval.
