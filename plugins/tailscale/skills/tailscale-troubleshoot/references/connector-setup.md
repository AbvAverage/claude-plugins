# Connector setup (one time)

The connector links Claude to the tailnet through Tailscale's API. It runs on the user's own
device: the Windows laptop (Claude desktop app or Claude Code there) or the phone (Claude Code in
Horus). Credentials must be saved on whichever device runs it.

Walk the user through these steps one at a time and confirm each before moving on.
Never ask them to paste the secret into the chat.

## 1. Make a tag for the connector (admin console → Access controls)

Tailscale requires a tag on any OAuth client that can manage devices or make auth keys. The tag
is just a label for anything the connector creates. It doesn't change existing devices.

In the policy file, add (or merge into an existing `tagOwners` block):
```json
"tagOwners": {
  "tag:claude": ["autogroup:admin"],
},
```
In the visual editor, use the Tags section instead: create `claude`, owned by admins.

## 2. Create the OAuth client (admin console → Settings → Trust credentials)

Select **+ Credential** → **OAuth** → description "Claude Tailscale plugin". Then grant:

| Area | Scope ID | Access | Why |
|---|---|---|---|
| Devices – Core | `devices:core` | Read + Write | list, approve, rename, remove, key expiry. Needs tag `tag:claude` |
| Devices – Routes | `devices:routes` | Read + Write | approve subnet routes (home devices) |
| Devices – Posture attributes | `devices:posture_attributes` | Read + Write | Tailscale requires it alongside the policy file scope |
| Policy file | `policy_file` | Read + Write | read and edit access rules |
| DNS | `dns` | Read + Write | MagicDNS settings |
| Auth keys | `auth_keys` | Read + Write | make keys for new devices. Needs tag `tag:claude` |
| Users | `users:read` | Read | who owns which device |
| Logs – Configuration | `logs:configuration:read` | Read | audit log ("who changed what") |
| Feature settings | `feature_settings:read` | Read | tailnet status summary |

Deliberately **not** granted: OAuth keys, API tokens, users write, and `all`. This keeps the
connector from minting new credentials or changing anyone's role.

Generate, then copy the **Client ID** and **Client secret**. The secret is shown only once.

## 3. Store the credentials on each device that runs Claude Code

Use either method; environment variables win if both are set.

**Windows (PowerShell, normal user):**
```powershell
[Environment]::SetEnvironmentVariable('TAILSCALE_OAUTH_CLIENT_ID', '<client id>', 'User')
[Environment]::SetEnvironmentVariable('TAILSCALE_OAUTH_CLIENT_SECRET', '<client secret>', 'User')
```
The plugin reads these saved settings directly, but the connector only rereads them when it
restarts. Fully quit the Claude desktop app (closing the window isn't enough: quit from the tray
icon, or run `Stop-Process -Name Claude -Force`), or restart Claude Code, then reopen.

**Horus (Alpine):** Horus runs Claude Code as a different user (`harness_claude`, home
`/home/harness_claude`) than its Bare terminal (the user's own account). The file must be in
**Claude Code's** home, so write it from inside a Claude Code session in `!` shell mode:
```sh
printf 'TAILSCALE_OAUTH_CLIENT_ID=<client id>\nTAILSCALE_OAUTH_CLIENT_SECRET=<client secret>\n' > ~/.tailscale-plugin.env && chmod 600 ~/.tailscale-plugin.env && awk -F= '{print $1, length($2)}' ~/.tailscale-plugin.env
```
Expected output: ID 17 characters, secret 64. Then restart Claude Code (`/exit`, "Open Claude Code
again"). The secret will be in that session's transcript; mention that, and that rotating the OAuth
client fixes it if they care. A file written from the Bare terminal (`/home/<user>`) is NOT seen.

**Termux:** Claude Code runs as the Termux user, so the same line in the normal Termux shell works
(or `pkg install nano` and edit `~/.tailscale-plugin.env`). Termux and Horus don't share files.

## 4. Node.js 20.11 or newer (the connector runs on it)

- Windows: `winget install OpenJS.NodeJS.LTS`
- Horus: `apk add nodejs npm`
- Termux: `pkg install nodejs`

## 5. Test

Restart Claude Code and ask "check my tailnet". The first start downloads the connector, which
can take ~30 s.

## Error → fix

| Error | Fix |
|---|---|
| "No Tailscale credentials found" | Step 3 not done on this device, or Claude wasn't restarted |
| 401 / invalid client | Wrong ID/secret, or the client was deleted. Make a new one (step 2) |
| 403 / insufficient scope | Add the missing scope from the table to the OAuth client (edit or recreate it) |
| Tag error when creating the client | Step 1 missing: `tag:claude` must exist in `tagOwners` |
| fetch failed / ENOTFOUND / proxy 403 | No internet path to api.tailscale.com from this session. Use Claude Code on the laptop or in Horus |
| Could not start npx | Install Node.js (step 4) |
| Horus: "no credentials" though the file exists | It's in the Bare terminal user's home. Write it from inside Claude Code with `!` shell mode (step 3); the launcher log shows which home it searched |

**Launcher log:** every start writes where each credential was found (never the values) to
`tailscale-plugin-launcher.log` in the temp folder. Windows: `notepad $env:TEMP\tailscale-plugin-launcher.log`.
Horus/Termux: `cat ${TMPDIR:-/tmp}/tailscale-plugin-launcher.log`. Ask the user to paste it when the
connector says no credentials were found.

## Optional knobs (environment variable or a line in `~/.tailscale-plugin.env`)

| Setting | Default | Effect |
|---|---|---|
| `TAILSCALE_READONLY=1` | off | connector can only look, never change |
| `TAILSCALE_PROFILE` | `core` | `minimal` = status/devices/audit only; `full` = every tool |
| `TAILSCALE_REQUIRE_APPROVAL` | `1` | forces an approval prompt on changes that can't be undone |
| `TAILSCALE_LOCAL_CLI` | auto | on when the `tailscale` command exists (the laptop), adds local ping/netcheck |
| `TAILSCALE_MCP_PACKAGE` | `@yawlabs/tailscale-mcp@0.25.1` | pin a different connector version |

**API key instead of OAuth:** admin console → Settings → Keys → Generate API access token, then
set `TAILSCALE_API_KEY`. It expires after 90 days at most.
