#!/usr/bin/env node
// Starts the Tailscale connector (open-source @yawlabs/tailscale-mcp) the same way on
// Windows, Linux (including Horus/Alpine and Termux on Android) and macOS.
//
// Credentials never live in the plugin. Each one is taken from the first place it's found:
//   1. this process's environment variables
//   2. Windows only: your saved user environment variables, read straight from the registry
//      (so it works even if the app that started us has an old or trimmed environment)
//   3. a private file in your home folder: ~/.tailscale-plugin.env  (KEY=value lines)
//
// Every start writes a short log (never any secret values) to:
//   <temp folder>/tailscale-plugin-launcher.log
//   Windows: notepad $env:TEMP\tailscale-plugin-launcher.log
//
// Nothing here may write to stdout: stdout is the connector's channel to Claude.

import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const PINNED_PACKAGE = '@yawlabs/tailscale-mcp@0.25.1';
const CRED_KEYS = ['TAILSCALE_OAUTH_CLIENT_ID', 'TAILSCALE_OAUTH_CLIENT_SECRET', 'TAILSCALE_API_KEY'];
const isWin = process.platform === 'win32';
const LOG_FILE = join(tmpdir(), 'tailscale-plugin-launcher.log');

const report = [];
const note = (msg) => report.push(msg);
const say = (msg) => { process.stderr.write(`[tailscale plugin] ${msg}\n`); note(msg); };

note(`started ${new Date().toISOString()} on ${process.platform} with node ${process.version}`);

// 1. Environment. Treat empty values and unexpanded "${...}" placeholders as unset.
const env = { ...process.env };
const source = {};
for (const [k, v] of Object.entries(env)) {
  if (k.startsWith('TAILSCALE_') && (v === '' || /^\$\{.*\}$/.test(v))) delete env[k];
}
for (const k of CRED_KEYS) if (env[k] !== undefined) source[k] = 'environment';

// 2. Windows: saved user environment variables, straight from the registry.
if (isWin) {
  for (const k of CRED_KEYS) {
    if (env[k] !== undefined) continue;
    const v = readWindowsUserVar(k);
    if (v) { env[k] = v; source[k] = 'Windows user settings (registry)'; }
  }
}

// 3. The private credentials file, in any likely home folder.
const homes = [...new Set([
  homedir(),
  process.env.USERPROFILE,
  process.env.HOME,
  process.env.HOMEDRIVE && process.env.HOMEPATH ? process.env.HOMEDRIVE + process.env.HOMEPATH : undefined,
].filter(Boolean))];
for (const home of homes) {
  const file = join(home, '.tailscale-plugin.env');
  const found = existsSync(file);
  note(`credentials file ${file}: ${found ? 'found' : 'not found'}`);
  if (!found) continue;
  try {
    for (const raw of readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const m = line.match(/^(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (!m) continue;
      const value = m[2].trim().replace(/^(['"])(.*)\1$/, '$2');
      if (env[m[1]] === undefined && value !== '') {
        env[m[1]] = value;
        if (CRED_KEYS.includes(m[1])) source[m[1]] = `file ${file}`;
      }
    }
  } catch (e) {
    say(`Could not read ${file}: ${e.message}`);
  }
}

for (const k of CRED_KEYS) note(`${k}: ${source[k] ?? 'not found'}`);

// Safe defaults; set any of these yourself to override.
env.TAILSCALE_PROFILE ??= 'core';            // status, devices, audit log, access rules, DNS, keys, users
env.TAILSCALE_REQUIRE_APPROVAL ??= '1';      // force an approval prompt on changes that can't be undone
env.TAILSCALE_TAILNET ??= '-';               // "-" = the tailnet the credentials belong to
if (env.TAILSCALE_LOCAL_CLI === undefined && hasTailscaleCli()) {
  env.TAILSCALE_LOCAL_CLI = '1';             // local status / ping / netcheck where the tailscale CLI exists
}
note(`profile=${env.TAILSCALE_PROFILE} approval=${env.TAILSCALE_REQUIRE_APPROVAL} local_cli=${env.TAILSCALE_LOCAL_CLI ?? 'off'}`);

const hasOAuth = env.TAILSCALE_OAUTH_CLIENT_ID && env.TAILSCALE_OAUTH_CLIENT_SECRET;
if (!hasOAuth && !env.TAILSCALE_API_KEY) {
  say('No Tailscale credentials found. Save TAILSCALE_OAUTH_CLIENT_ID and TAILSCALE_OAUTH_CLIENT_SECRET');
  say(`as user environment variables or in ${join(homes[0] ?? '~', '.tailscale-plugin.env')} (see the plugin README).`);
}

writeLog();

const pkg = env.TAILSCALE_MCP_PACKAGE || PINNED_PACKAGE;
const npxArgs = ['-y', pkg];

// On Windows, npx is a .cmd file that Node can't launch directly, so go through cmd.exe.
const child = isWin
  ? spawn(env.ComSpec || 'cmd.exe', ['/d', '/c', 'npx', ...npxArgs], { stdio: 'inherit', env, windowsHide: true })
  : spawn('npx', npxArgs, { stdio: 'inherit', env });

child.on('error', (e) => {
  say(`Could not start npx (${e.message}). Install Node.js 20.11 or newer (with npm):`);
  say('  Windows: winget install OpenJS.NodeJS.LTS   Horus/Alpine: apk add nodejs npm   Termux: pkg install nodejs');
  writeLog();
  process.exit(1);
});
child.on('exit', (code) => process.exit(code ?? 1));
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => { try { child.kill(sig); } catch { /* already gone */ } });
}

function readWindowsUserVar(name) {
  try {
    const reg = join(process.env.SystemRoot || process.env.windir || 'C:\\Windows', 'System32', 'reg.exe');
    const r = spawnSync(reg, ['query', 'HKCU\\Environment', '/v', name], { encoding: 'utf8', timeout: 5000, windowsHide: true });
    if (r.status !== 0 || !r.stdout) return undefined;
    return parseRegQuery(r.stdout, name);
  } catch {
    return undefined;
  }
}

function parseRegQuery(text, name) {
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(\S+)\s+REG_(?:EXPAND_)?SZ\s+(.*?)\s*$/);
    if (m && m[1].toUpperCase() === name.toUpperCase() && m[2]) return m[2];
  }
  return undefined;
}

function hasTailscaleCli() {
  try {
    const r = spawnSync('tailscale', ['version'], { stdio: 'ignore', shell: isWin, timeout: 5000, windowsHide: true });
    return r.status === 0;
  } catch {
    return false;
  }
}

function writeLog() {
  try { writeFileSync(LOG_FILE, report.join('\n') + '\n'); } catch { /* logging is best-effort */ }
}
