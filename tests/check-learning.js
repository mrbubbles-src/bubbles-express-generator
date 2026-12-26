import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { freePort, installCli, pm, run, runtime } from './packed.js';

const withDatabases = process.argv.includes('--databases');
const project = `bubbles-learning-${randomUUID()}`;
const password = randomUUID();
const temp = mkdtempSync(path.join(tmpdir(), 'bubbles-learning-'));
// Never read or migrate the developer's databases.
delete process.env.DATABASE_URL;
delete process.env.MONGO_DB_URI;

/** Scope all database operations to this test run's isolated Compose project. */
function compose(...args) {
  const file = path.join(import.meta.dirname, 'learning.compose.yaml');
  return execFileSync('docker', ['compose', '-p', project, '-f', file, ...args], {
    cwd: temp,
    env: { ...process.env, TEST_DB_PASSWORD: password },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();
}

/** Give each lesson a fresh database and use the same local setup as its README. */
function connect(cwd, db, name) {
  const address = compose('port', db, db === 'pg' ? '5432' : '27017');
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  if (db === 'pg') {
    compose('exec', '-T', 'pg', 'createdb', '-U', 'postgres', name);
    writeFileSync(
      path.join(cwd, '.env'),
      `DATABASE_URL=postgres://postgres:${password}@${address}/${name}\n`,
    );
    run(cwd, pm, ['run', 'db:migrate']);
  } else {
    writeFileSync(path.join(cwd, '.env'), `MONGO_DB_URI=mongodb://${address}/${name}\n`);
  }
}

/** Start an actual generated server, wait for the listener, then terminate it on every exit path. */
async function serve(cwd, language, check) {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const child = spawn(runtime, [`src/server.${language}`], {
    cwd,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const closed = once(child, 'close');
  const logs = createInterface({ input: child.stdout });
  const timeout = setTimeout(() => child.kill('SIGKILL'), 20_000);
  try {
    const [line] = await Promise.race([once(logs, 'line'), closed]);
    assert.equal(line, `Listening on ${origin}`);
    await check(async (method, route, status, data) => {
      const response = await fetch(origin + route, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: typeof data === 'string' ? data : JSON.stringify(data),
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(response.status, status, `${method} ${route} in ${cwd}`);
      return response.headers.get('content-type')?.includes('application/json')
        ? response.json()
        : response.text();
    }, port);
  } finally {
    clearTimeout(timeout);
    logs.close();
    if (child.exitCode === null && !child.signalCode) child.kill();
    await closed;
  }
}

/** Check the stage boundary, request contract and which notes survive a restart. */
async function checkLesson(cwd, language, stage, db) {
  let note;
  await serve(cwd, language, async (request, port) => {
    assert.equal(await request('GET', '/', 200), 'Hello Express!');
    if (stage === 'minimal') {
      await request('GET', '/notes', 404);
      const competing = spawnSync(runtime, [`src/server.${language}`], {
        cwd,
        env: { ...process.env, PORT: String(port) },
        encoding: 'utf8',
        timeout: 5000,
      });
      assert.equal(competing.status, 1);
      assert.match(competing.stderr, /set PORT to a free port/);
      assert.doesNotMatch(competing.stdout, /Listening on/);
      return;
    }
    assert.deepEqual(await request('GET', '/notes', 200), []);
    for (const title of [null, 4, '  ']) await request('POST', '/notes', 400, { title });
    if (stage === 'middleware' || db) {
      assert.deepEqual(await request('POST', '/notes', 400, '{'), { error: 'Invalid JSON.' });
    }
    note = await request('POST', '/notes', 201, { title: '  Test  ', id: 'ignored', extra: true });
    assert.equal(typeof note.id, 'string');
    assert.notEqual(note.id, 'ignored');
    assert.deepEqual(note, { id: note.id, title: 'Test' });
    assert.deepEqual(await request('GET', '/notes', 200), [note]);
    if (stage !== 'crud') await request('GET', `/notes/${note.id}`, 404);
  });
  if (!db && stage !== 'middleware') return;
  await serve(cwd, language, async (request) => {
    assert.deepEqual(await request('GET', '/notes', 200), db ? [note] : []);
    if (stage !== 'crud') return;
    const route = `/notes/${note.id}`;
    assert.deepEqual(await request('GET', route, 200), note);
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      await request(
        method,
        '/notes/invalid',
        400,
        method === 'PATCH' ? { title: 'New' } : undefined,
      );
    }
    await request('PATCH', route, 400, { title: '' });
    const updated = await request('PATCH', route, 200, { title: ' New ', id: 'wrong' });
    assert.deepEqual(updated, { id: note.id, title: 'New' });
    assert.deepEqual(await request('GET', route, 200), updated);
    await request('DELETE', route, 204);
    await request('GET', route, 404);
    await request('PATCH', route, 404, { title: 'Missing' });
    await request('DELETE', route, 404);
    assert.deepEqual(await request('GET', '/notes', 200), []);
  });
}

/** Verify the packed command, actual dependency graph and instructions for each learning project. */
async function checkAll() {
  const cli = installCli(temp);
  if (withDatabases) compose('up', '-d', '--wait', '--wait-timeout', '90');
  for (const language of ['js', 'ts']) {
    for (const stage of ['minimal', 'http', 'routing', 'middleware', 'database', 'crud']) {
      for (const db of ['database', 'crud'].includes(stage) ? ['pg', 'mongo'] : [null]) {
        const name = [language, stage, db].filter(Boolean).join('_');
        const cwd = path.join(temp, name);
        const args = ['--learning', '--preset', stage, `--${language}`, '--pm', pm];
        if (db) args.push(`--${db}`);
        run(temp, runtime, [cli, name, ...args]);
        if (language === 'ts') run(cwd, pm, ['run', 'typecheck']);
        if (db) {
          const result = spawnSync(runtime, [`src/server.${language}`], {
            cwd,
            encoding: 'utf8',
            timeout: 10_000,
          });
          assert.equal(result.status, 1);
          assert.match(result.stderr, db === 'pg' ? /Set DATABASE_URL/ : /Set MONGO_DB_URI/);
          if (db === 'pg') run(cwd, pm, ['run', 'db:generate']);
          if (!withDatabases) continue;
          connect(cwd, db, name);
        }
        await checkLesson(cwd, language, stage, db);
        console.log(`HTTP checks passed for ${name} with ${pm}`);
      }
    }
  }
}

try {
  await checkAll();
} finally {
  try {
    if (withDatabases) compose('down', '--volumes');
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}
