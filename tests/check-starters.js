import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { freePort, installCli, pm, run, runtime } from './packed.js';

/** Exercise the production entry, native TypeScript or Bun's watcher over a real HTTP socket. */
async function checkServer(cwd, language, development = false) {
  const compiled = !development && pm === 'npm' && language === 'ts';
  const entry = compiled ? 'dist/server.js' : `src/server.${language}`;
  const watch = development && pm === 'bun';
  const port = await freePort();
  const child = spawn(runtime, watch ? ['--watch', '--no-clear-screen', entry] : [entry], {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: development ? 'development' : 'production',
      CORS_ORIGIN: 'https://app.example',
      PORT: String(port),
      LOG_LEVEL: 'info',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const result = once(child, 'close');
  const timeout = setTimeout(() => child.kill('SIGKILL'), 15_000);
  const logs = createInterface({ input: child.stdout });
  const records = [];
  logs.on('line', (line) => records.push(line));
  try {
    const [first] = await Promise.race([once(logs, 'line'), result]);
    assert.equal(JSON.parse(first)?.port, port, `Server failed to start: ${first}`);
    const url = `http://127.0.0.1:${port}`;
    const response = await fetch(`${url}/health?key=private-marker`, {
      headers: { authorization: 'Bearer private-marker', cookie: 'token=private-marker' },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { status: 'ok' });
    const id = response.headers.get('x-request-id');
    assert.ok(id);
    const oversized = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ value: 'private-marker'.repeat(8000) }),
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).statusCode, 413);
    child.kill(development ? 'SIGINT' : 'SIGTERM');
    const [exitCode] = await result;
    assert.equal(exitCode, 0);
    assert.ok(records.some((line) => JSON.parse(line).req?.id === id));
    assert.ok(!records.join('').includes('private-marker'));
  } finally {
    if (child.exitCode === null && !child.signalCode) child.kill('SIGKILL');
    clearTimeout(timeout);
    logs.close();
    await result;
  }
}

/** Exercise the packed custom path with the documented example, leaving its code inert. */
function checkCustom(temp, cli) {
  const source = path.resolve(import.meta.dirname, '../docs/examples/starters');
  const project = path.join(temp, 'custom-notes');
  const options = ['--template', source, '--item', 'notes'];
  run(temp, runtime, [cli, ...options, '--check']);
  assert.ok(!existsSync(project));
  run(temp, runtime, [cli, 'custom-notes', ...options, '-y']);
  assert.equal(JSON.parse(readFileSync(path.join(project, 'package.json'))).name, 'custom-notes');
  for (const filename of ['src/server.js', '.gitignore']) {
    assert.deepEqual(
      readFileSync(path.join(project, filename)),
      readFileSync(path.join(source, 'notes/files', filename)),
    );
  }
  for (const filename of [
    'node_modules',
    '.nvmrc',
    'bubbles.template.json',
    'bubbles.registry.json',
  ]) {
    assert.ok(!existsSync(path.join(project, filename)));
  }
}

/** Install the local tarball and check every distinct output without contacting a database. */
async function checkStarters(temp) {
  const cli = installCli(temp);
  checkCustom(temp, cli);

  if (pm === 'bun') {
    const tool = path.join(temp, 'tool');
    run(tool, 'bunx', [
      '--no-install',
      '--bun',
      'bubbles-express-generator',
      'probe',
      '--node',
      'current',
      '--skip-install',
      '-y',
    ]);
    const pinned = readFileSync(path.join(tool, 'probe', '.nvmrc'), 'utf8').trim();
    assert.equal(pinned, process.versions.node);
  }

  for (const language of ['js', 'ts']) {
    for (const db of ['no-db', 'mongo', 'pg']) {
      for (const auth of db === 'no-db' ? [false] : [false, true]) {
        const name = `${language}-${db}${auth ? '-auth' : ''}`;
        const cwd = path.join(temp, name);
        const args = [`--${language}`, `--${db}`, '--pm', pm];
        if (auth) args.push('--auth');
        run(temp, runtime, [cli, name, ...args]);
        assert.equal(existsSync(path.join(cwd, 'src', 'routes', `users.${language}`)), auth);
        assert.equal(
          readFileSync(path.join(cwd, '.env.example'), 'utf8').includes('JWT_SECRET'),
          auth,
        );
        assert.ok(!existsSync(path.join(cwd, 'compose.yaml')));
        if (db !== 'no-db') {
          const local = `${name}-local`;
          run(temp, runtime, [cli, local, ...args, '--docker', '--skip-install']);
          assert.ok(existsSync(path.join(temp, local, 'compose.yaml')));
          const env = readFileSync(path.join(temp, local, '.env'), 'utf8');
          assert.match(env, /127\.0\.0\.1:/);
          assert.equal(env.includes('JWT_SECRET'), auth);
          assert.ok(!existsSync(path.join(temp, local, 'Dockerfile')));

          const full = `${name}-full`;
          run(temp, runtime, [cli, full, ...args, '--docker-server']);
          const server = path.join(temp, full);
          assert.ok(!existsSync(path.join(server, 'node_modules')));
          assert.ok(existsSync(path.join(server, '.dockerignore')));
          const compose = readFileSync(path.join(server, 'compose.yaml'), 'utf8');
          assert.ok(compose.includes('server:\n    build: .'));
          assert.ok(
            readFileSync(path.join(server, 'Dockerfile'), 'utf8').includes(
              `node:${process.versions.node}-bookworm-slim`,
            ),
          );
        }
        assert.ok(existsSync(path.join(cwd, '.gitignore')));
        assert.ok(existsSync(path.join(cwd, '.env.example')));
        assert.equal(readFileSync(path.join(cwd, '.nvmrc'), 'utf8').trim(), process.versions.node);
        run(cwd, pm, ['run', 'lint']);
        run(cwd, pm, ['run', 'test']);
        if (language === 'ts') {
          const types = JSON.parse(
            readFileSync(path.join(cwd, 'node_modules/@types/node/package.json'), 'utf8'),
          );
          assert.equal(types.version.split('.')[0], process.versions.node.split('.')[0]);
          run(cwd, pm, ['run', 'typecheck']);
          run(cwd, pm, ['run', 'build']);
        }
        if (db === 'no-db') {
          await checkServer(cwd, language);
          if (language === 'ts' || pm === 'bun') await checkServer(cwd, language, true);
        }
        if (db === 'pg') {
          run(cwd, pm, ['run', 'db:generate']);
          const result = spawnSync(pm, ['run', 'db:migrate'], {
            cwd,
            encoding: 'utf8',
            shell: process.platform === 'win32',
            env: { ...process.env, DATABASE_URL: '' },
          });
          assert.equal(result.status, 1);
          assert.match(result.stdout + result.stderr, /Set DATABASE_URL in \.env/);
        }
      }
    }
  }
}

const temp = mkdtempSync(path.join(tmpdir(), 'bubbles-starters-'));
try {
  await checkStarters(temp);
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
