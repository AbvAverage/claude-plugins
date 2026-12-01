# Moving files between phone and laptop

## Taildrop (built into Tailscale)

Works between the user's own devices. Both must be online in Tailscale. No setup beyond having
Tailscale installed.

**Phone → laptop**
- Any app's **Share** button → **Tailscale** → tap the laptop.
- It lands in the laptop's **Downloads** folder (`C:\Users\<you>\Downloads`, Tailscale 1.34+).

**Laptop → phone**
- File Explorer: right-click the file → **Send with Tailscale** → pick the phone. (On Windows 11
  it may sit under "Show more options".)
- Or PowerShell (note the colon after the device name):
  ```powershell
  tailscale file cp "C:\Users\<you>\Pictures\photo.jpg" <phone-name>:
  ```
  `tailscale status` shows the exact device names.
- The phone shows a notification. Tapping it opens the file in the **Downloads** section of the
  Files app.

**From inside Horus or Termux** there's no Tailscale command. Either:
- copy the file somewhere the Android Files app can see, then use the Share → Tailscale route, or
- use `scp` once SSH to the laptop is set up (`references/ssh-windows.md`):
  ```sh
  scp ./file.zip laptop:Downloads/            # phone → laptop
  scp laptop:Downloads/file.zip .             # laptop → phone
  ```
  (`laptop` is the shortcut from the SSH guide's `~/.ssh/config`. Termux needs
  `termux-setup-storage` once to reach shared phone storage.)

## If a Taildrop doesn't arrive

- Both devices online? (`tailnet-status`)
- The target device must belong to the same user. Tagged devices and devices shared from another
  account can't receive.
- Phone: check notification permission for the Tailscale app.
- Big files over a relayed (DERP) path are slow. `tailscale ping <device>` on the laptop shows
  whether the path is direct.
