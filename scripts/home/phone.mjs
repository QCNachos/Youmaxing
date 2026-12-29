import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const cliEnv = { ...process.env, TAILSCALE_BE_CLI: '1' };

export function phoneStatus(invoke = spawnSync) {
  const targets = [
    '/Applications/Tailscale.app/Contents/MacOS/Tailscale',
    join(homedir(),'Applications/Tailscale.app/Contents/MacOS/Tailscale'),
    'tailscale', '/opt/homebrew/bin/tailscale', '/usr/local/bin/tailscale',
  ];
  let reason;
  for (const command of targets) {
    const result = invoke(command, ['status','--json'], {
      env: cliEnv, encoding: 'utf8', timeout: 8000, maxBuffer: 8 * 1024 * 1024,
    });
    if (result.error?.code === 'ENOENT') continue;
    if (result.error) {
      reason ??= 'Could not run Tailscale (' + result.error.code + '). Open the app and reconnect.';
      continue;
    }
    let status;
    try {
      status = JSON.parse(result.stdout);
    } catch {
      reason ??= result.status === 0
        ? 'Tailscale returned no usable status. Reopen it and check the CLI integration.'
        : 'Tailscale status failed (exit ' + result.status + '). Launch Tailscale and connect.';
      continue;
    }
    if (status?.BackendState === 'NeedsLogin') return {reason:'Sign in to Tailscale on your Mac.'};
    if (status?.BackendState === 'NeedsMachineAuth') return {reason:'Approve this Mac in your Tailscale admin console.'};
    if (status?.BackendState !== 'Running' || result.status !== 0) {
      return {reason:'Tailscale is not connected. Turn it on in the Mac menu bar.'};
    }
    const host = String(status.Self?.DNSName || '').toLowerCase().replace(/\.$/,'');
    if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+\.ts\.net$/.test(host)) {
      return {reason:'No private Tailscale hostname is available. Check MagicDNS.'};
    }
    return {command,site:'https://' + host + ':8443'};
  }
  return {reason:reason ?? 'Tailscale was not found. Install it from https://tailscale.com/download/mac and open it.'};
}
