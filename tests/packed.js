import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readdirSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';

export const pm = process.argv[2] ?? 'npm';
if (!['npm', 'bun'].includes(pm)) throw new Error('Expected npm or bun.');
export const runtime = pm === 'bun' ? 'bun' : process.execPath;
const root = path.resolve(import.meta.dirname, '..');

/** Run one build step in its own project, forwarding diagnostics to the CI log. */
export function run(cwd, command, args) {
  execFileSync(command, args, {
    cwd,
    stdio: ['ignore', 'inherit', 'inherit'],
    shell: process.platform === 'win32',
    env: { ...process.env, BUBBLES_SKIP_INSTALL: '0' },
  });
}

/** Ask the OS for an available port so separate package-manager checks can run concurrently. */
export async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  probe.close();
  await once(probe, 'close');
  return port;
}

/** Test the published file layout using only the local archive and an isolated install. */
export function installCli(temp) {
  const archive = execFileSync('npm', ['pack', '--silent', '--pack-destination', temp], {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  }).trim();
  const tool = path.join(temp, 'tool');
  run(temp, 'npm', ['install', '--prefix', tool, '--ignore-scripts', path.join(temp, archive)]);
  const installed = path.join(tool, 'node_modules/bubbles-express-generator');
  const contents = readdirSync(installed, { recursive: true });
  for (const file of contents) {
    assert.ok(!file.split(path.sep).includes('.agents'), 'Repository skills must stay local');
    assert.ok(!['SKILL.md', 'CLAUDE.md'].includes(path.basename(file)), `Unexpected file: ${file}`);
  }
  return path.join(installed, 'cli/index.js');
}
