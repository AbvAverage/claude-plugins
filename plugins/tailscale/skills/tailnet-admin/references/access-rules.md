# Editing access rules (the tailnet policy file) safely

A bad policy can cut every device off from every other device. Follow all steps, every time.

## Steps

1. **Read** the live policy with `tailscale_get_acl`. It returns the HuJSON text (comments kept)
   and an **ETag**. Keep both.
2. **Back up.** If file tools are available, save the exact text as
   `tailnet-policy-backup-<YYYYMMDD-HHMM>.hujson` in the current working folder. List this on the
   change card ("I'll save a backup first") so the user's yes covers it. Without file tools, put
   the full current policy in a collapsed code block in the reply before changing anything.
3. **Draft** the smallest edit that does the job. Keep the user's existing style: if the policy
   uses `grants`, add a grant; if it uses `acls`, add an acl. Keep comments.
4. **Validate** with `tailscale_validate_acl`. Fix and re-validate until it passes.
5. **Show the impact:**
   - `tailscale_diff_acl_access` (proposed vs live): who gains and who loses access.
   - **Lockout check** with `tailscale_preview_acl`: the user's phone can still reach the laptop
     (at least port 22 if SSH is set up), and the laptop can still reach the phone.
   - Show only the changed lines as a diff, plus a 1–3 line plain-English summary.
6. **Change card → explicit yes** (see SKILL.md). Mention that Claude's own approval prompt will
   also appear.
7. **Apply** with `tailscale_update_acl`, passing the ETag from step 1. If the ETag is rejected,
   someone else changed the policy in the meantime. Start over from step 1; never force it.
8. **Verify** by re-reading. Then ask the user to test the real connection, e.g. `ssh laptop` from
   the phone.

**Rollback:** if anything breaks, offer to restore the backup text with the same steps (validate →
card → yes → update).

## Reference snippets

Default "everything can reach everything", newer `grants` style:
```json
"grants": [
  { "src": ["*"], "dst": ["*"], "ip": ["*"] }
]
```
Older `acls` style of the same thing:
```json
"acls": [
  { "action": "accept", "src": ["*"], "dst": ["*:*"] }
]
```

Tag owner needed by this plugin's connector:
```json
"tagOwners": {
  "tag:claude": ["autogroup:admin"]
}
```

Let the user's own devices reach the home network behind the laptop (subnet router), only
needed if the policy is no longer allow-all:
```json
{ "src": ["autogroup:member"], "dst": ["192.168.1.0/24"], "ip": ["*"] }
```

Auto-approve the laptop's home route so it never waits for approval:
```json
"autoApprovers": {
  "routes": { "192.168.1.0/24": ["autogroup:admin"] }
}
```
