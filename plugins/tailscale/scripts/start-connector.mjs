#!/usr/bin/env node
// Starts the Tailscale connector (open-source @yawlabs/tailscale-mcp) the same way on
// Windows, Linux (including Horus/Alpine and Termux on Android) and macOS.
//
// Credentials never live in the plugin. They come from, in order:
//   1. environment variables (TAILSCALE_OAUTH_CLIENT_ID + TAILSCALE_OAUTH_CLIENT_SECRET,
//      or TAILSCALE_API_KEY)
//   2. a private file in your home folder: ~/.tailscale-plugin.env  (KEY=value lines)
//
// Nothing here may write to stdout: stdout is the connector's channel to Claude.

import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PINNED_PACKAGE = '@yawlabs/tailscale-mcp@0.25.1';
const CREDS_FILE = join(homedir(), '.tailscale-plugin.env');
const isWin = process.platform === 'win32';

const log = (msg) => process.stderr.write(`[tailscale plugin] ${msg}\n`);

// Treat empty values and unexpanded "${...}" placeholders as unset.
const env = { ...process.env };
for (const [k, v] of Object.entries(env)) {
  if (k.startsWith('TAILSCALE_') && (v === '' || /^\$\{.*\}$/.test(v))) delete env[k];
}

// Fallback: read KEY=value lines from the private credentials file.
if (existsSync(CREDS_FILE)) {
  try {
    for (const raw of readFileSync(CREDS_FILE, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (!m) continue;
      const value = m[2].replace(/^(['"])(.*)\1$/, '$2');
      if (env[m[1]] === undefined && value !== '') env[m[1]] = value;
    }
  } catch (e) {
    log(`Could not read ${CREDS_FILE}: ${e.message}`);
  }
}

// Safe defaults; set any of these yourself to override.
env.TAILSCALE_PROFILE ??= 'core';            // status, devices, audit log, access rules, DNS, keys, users
env.TAILSCALE_REQUIRE_APPROVAL ??= '1';      // force an approval prompt on changes that can't be undone
env.TAILSCALE_TAILNET ??= '-';               // "-" = the tailnet the credentials belong to
if (env.TAILSCALE_LOCAL_CLI === undefined && hasTailscaleCli()) {
  env.TAILSCALE_LOCAL_CLI = '1';             // adds local status / ping / netcheck on machines with the tailscale CLI
}

const hasOAuth = env.TAILSCALE_OAUTH_CLIENT_ID && env.TAILSCALE_OAUTH_CLIENT_SECRET;
if (!hasOAuth && !env.TAILSCALE_API_KEY) {
  log('No Tailscale credentials found. Put TAILSCALE_OAUTH_CLIENT_ID and TAILSCALE_OAUTH_CLIENT_SECRET in your environment');
  log(`or in ${CREDS_FILE} (see the plugin README). Starting anyway so Claude can explain the problem.`);
}

const pkg = env.TAILSCALE_MCP_PACKAGE || PINNED_PACKAGE;
const npxArgs = ['-y', pkg];

// On Windows, npx is a .cmd file that Node can't launch directly, so go through cmd.exe.
const child = isWin
  ? spawn(env.ComSpec || 'cmd.exe', ['/d', '/c', 'npx', ...npxArgs], { stdio: 'inherit', env, windowsHide: true })
  : spawn('npx', npxArgs, { stdio: 'inherit', env });

child.on('error', (e) => {
  log(`Could not start npx (${e.message}). Install Node.js 20.11 or newer (with npm):`);
  log('  Windows: winget install OpenJS.NodeJS.LTS   Horus/Alpine: apk add nodejs npm   Termux: pkg install nodejs');
  process.exit(1);
});
child.on('exit', (code) => process.exit(code ?? 1));
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => { try { child.kill(sig); } catch { /* already gone */ } });
}

function hasTailscaleCli() {
  try {
    const r = spawnSync('tailscale', ['version'], { stdio: 'ignore', shell: isWin, timeout: 5000, windowsHide: true });
    return r.status === 0;
  } catch {
    return false;
  }
}
