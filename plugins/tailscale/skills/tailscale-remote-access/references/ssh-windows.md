# SSH from the phone into the Windows laptop

Tailscale SSH's server side runs only on Linux and macOS, so on Windows use the built-in
**OpenSSH Server** and connect to it over the tailnet.

## Laptop: install and start the SSH server (admin PowerShell, ask first)

```powershell
# Already installed?
Get-WindowsCapability -Online | Where-Object Name -like 'OpenSSH.Server*'

# Install, start, and start automatically at boot
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Start-Service sshd
Set-Service -Name sshd -StartupType Automatic
```

**Firewall: allow SSH only from Tailscale.** The install usually creates a rule named
`OpenSSH-Server-In-TCP` that allows port 22 from anywhere. Narrow it, or create it:
```powershell
if (Get-NetFirewallRule -Name OpenSSH-Server-In-TCP -ErrorAction SilentlyContinue) {
  Set-NetFirewallRule -Name OpenSSH-Server-In-TCP -RemoteAddress 100.64.0.0/10
} else {
  New-NetFirewallRule -Name OpenSSH-Server-In-TCP -DisplayName 'OpenSSH Server (Tailscale only)' `
    -Direction Inbound -Protocol TCP -LocalPort 22 -RemoteAddress 100.64.0.0/10 -Action Allow
}
```
After this, SSH works only through Tailscale addresses, at home too. Use the laptop's 100.x IP or
its Tailscale name, not its 192.168.x address.

**Which username?** In PowerShell, run `$env:USERNAME`. That's the SSH login name (the folder name
under `C:\Users`). With a Microsoft-account sign-in, password logins use the **Microsoft account
password**, not the PIN. Keys (below) avoid passwords entirely.

## Phone: make a key and send the public half

```sh
# Horus (Alpine)
apk add openssh-client
ssh-keygen -t ed25519 -C "phone-horus"
cat ~/.ssh/id_ed25519.pub

# Termux
pkg install openssh
ssh-keygen -t ed25519 -C "phone-termux"
cat ~/.ssh/id_ed25519.pub
```
Horus and Termux each have their own key, so add both if the user uses both. The user can paste
the `.pub` line in chat; it's public. Never ask for `id_ed25519` (the private key).

## Laptop: authorize the key

Check whether the user is an administrator: `net localgroup administrators`.

**Admin account (most personal laptops)**, in admin PowerShell (ask first):
```powershell
$key = 'ssh-ed25519 AAAA... phone-horus'      # the .pub line
Add-Content -Path C:\ProgramData\ssh\administrators_authorized_keys -Value $key
icacls.exe "C:\ProgramData\ssh\administrators_authorized_keys" /inheritance:r /grant "Administrators:F" /grant "SYSTEM:F"
```
Windows ignores `~\.ssh\authorized_keys` for admin accounts. This file and its permissions are
what count.

**Standard (non-admin) account**, in normal PowerShell:
```powershell
New-Item -ItemType Directory -Force $env:USERPROFILE\.ssh | Out-Null
Add-Content -Path $env:USERPROFILE\.ssh\authorized_keys -Value 'ssh-ed25519 AAAA... phone-horus'
```

## Phone: connect

```sh
ssh <windows-user>@<laptop-name>        # or @100.x.y.z
```
Make a shortcut so it's just `ssh laptop` (same in Horus and Termux):
```sh
mkdir -p ~/.ssh && cat >> ~/.ssh/config <<'EOF'
Host laptop
  HostName 100.x.y.z
  User <windows-user>
EOF
```

**Optional: PowerShell instead of cmd as the remote shell** (admin, ask first):
```powershell
New-ItemProperty -Path "HKLM:\SOFTWARE\OpenSSH" -Name DefaultShell `
  -Value "C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe" -PropertyType String -Force
```

## If it fails

| Symptom | Check |
|---|---|
| Timeout | Laptop asleep or offline (`tailscale-troubleshoot`). Test with `nc -vz <ip> 22`. Check `Get-Service sshd` |
| Connection refused | `sshd` not running: `Start-Service sshd` |
| Permission denied (publickey) | Key in the wrong file for an admin account, or the `icacls` step was skipped |
| Name doesn't resolve | Use the 100.x IP (see DNS in the troubleshoot skill's `references/platforms.md`) |
| Logs: `C:\ProgramData\ssh\logs\` or Event Viewer → Applications and Services → OpenSSH | |
