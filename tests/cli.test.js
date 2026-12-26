import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const cli = path.resolve(import.meta.dirname, '../cli/index.js');
const currentMajor = process.versions.node.split('.')[0];
let cwd;

beforeEach(() => {
  cwd = fs.mkdtempSync(path.join(tmpdir(), 'bubbles-test-'));
});

afterEach(() => {
  fs.rmSync(cwd, { recursive: true, force: true, maxRetries: 3 });
});

/** Exercise the real executable with closed stdin, isolated files and no network by default. */
function run(args, env = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10_000,
    env: { ...process.env, BUBBLES_PM: '', BUBBLES_SKIP_INSTALL: '1', ...env },
  });
}

/** Read generated text relative to the test's private directory. */
function read(file) {
  return fs.readFileSync(path.join(cwd, file), 'utf8');
}

const profiles = [
  ['no-db', false, false],
  ...['pg', 'mongo'].flatMap((db) =>
    [false, true].flatMap((auth) =>
      [false, 'database', 'server'].map((docker) => [db, auth, docker]),
    ),
  ),
];

/** Check the container boundary, development runtime and migration order for a two-service app. */
function checkServerContainer({ db, pm, auth, key, language }) {
  const compose = read('api/compose.yaml');
  const dockerfile = read('api/Dockerfile');
  expect(compose).toContain('  server:\n    build: .');
  expect(compose).toContain('db:\n        condition: service_healthy');
  expect(compose).toContain('env_file: .env');
  expect(compose).toContain('127.0.0.1:${PORT:-3001}:${PORT:-3001}');
  expect(compose).toContain('./src:/app/src:ro');
  expect(compose).not.toMatch(/127\.0\.0\.1:(5432|27017)|JWT_SECRET/);
  const address =
    db === 'pg' ? 'postgres://postgres:postgres@db:5432/app' : 'mongodb://db:27017/app';
  expect(compose).toContain(`${key}: ${address}`);
  expect(compose.includes(`${pm} run db:migrate && exec ${pm} run dev`)).toBe(db === 'pg' && auth);
  expect(compose.includes('./drizzle:/app/drizzle')).toBe(db === 'pg');
  expect(dockerfile).toContain(`FROM node:${process.versions.node}-bookworm-slim`);
  expect(dockerfile.includes('oven/bun:')).toBe(pm === 'bun');
  expect(dockerfile).toContain(`${pm} install`);
  expect(dockerfile).toContain('USER node');
  expect(dockerfile).toContain(`CMD ["${pm}", "run", "dev"]`);
  const ignore = read('api/.dockerignore');
  expect(ignore).toContain('!.gitignore');
  expect(ignore).toContain('**/.env*');
  expect(ignore).toContain('**/node_modules');
  expect(ignore.includes('!tsconfig')).toBe(language === 'ts');
  expect(read('api/README.md')).toContain('docker compose logs -f server');
  expect(read('api/README.md')).not.toContain('nvm install');
}

it('records an explicit denial for the generator’s optional macOS watcher', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  expect(pkg.allowScripts.fsevents).toBe(false);
});

describe.each(['npm', 'bun'])('%s projects', (pm) => {
  describe.each(['js', 'ts'])('%s', (language) => {
    it.each(profiles)('assembles %s with auth=%s and docker=%s', (db, auth, docker) => {
      const flags = ['api', `--${language}`, `--${db}`, '--pm', pm];
      if (auth) flags.push('--auth');
      const inDocker = docker === 'server';
      if (docker) flags.push(inDocker ? '--docker-server' : '--docker');
      const result = run(flags);
      expect(result.status, result.stderr).toBe(0);
      const key = { pg: 'DATABASE_URL', mongo: 'MONGO_DB_URI' }[db];
      const steps = ['cd api'];
      if (inDocker) {
        steps.push('docker compose up --build -d --wait');
      } else {
        steps.push(`${pm} install`);
        if (docker) steps.push('docker compose up -d --wait');
        else if (key) steps.push(`# Set ${key} in .env`);
        if (db === 'pg' && auth) steps.push(`${pm} run db:migrate`);
        steps.push(`${pm} run dev`);
      }
      expect(result.stdout).toContain(`Next steps\n  ${steps.join('\n  ')}\n\nGET`);
      expect(result.stdout.includes(' · Auth')).toBe(auth);
      if (!docker) expect(result.stdout).not.toMatch(/docker|compose/i);
      expect(result.stdout).not.toContain('\x1b');
      expect(result.stdout).not.toContain('Shellby');

      const files = fs.readdirSync(path.join(cwd, 'api'), { recursive: true });
      const has = (file) => files.includes(path.normalize(file));
      const pkg = JSON.parse(read('api/package.json'));
      const { scripts, dependencies, devDependencies } = pkg;
      expect(pkg.name).toBe('api');
      expect(pkg.private).toBe(true);
      expect(pkg.allowScripts).toEqual(pm === 'npm' ? { fsevents: false } : undefined);
      expect(read('api/.nvmrc')).toBe(process.versions.node + '\n');
      expect(pkg.engines.node).toMatch(`^${currentMajor}.`);
      expect(read('api/README.md')).toContain(`Node.js ${process.versions.node}`);
      expect(scripts.lint).toBe('oxlint');
      expect(scripts.test).toContain('vitest run');
      expect(scripts.dev).toBe(`${pm === 'bun' ? 'bun' : 'node'} --watch src/server.${language}`);
      expect(scripts.start).toContain(pm === 'bun' ? `bun src/server.${language}` : 'node ');
      expect(has(`src/app.${language}`)).toBe(true);
      expect(has(`src/server.${language}`)).toBe(true);
      expect(has(`tests/app.test.${language}`)).toBe(true);
      expect(has('tsconfig.json')).toBe(language === 'ts');
      if (language === 'ts') {
        expect(devDependencies['@types/node']).toMatch(`^${currentMajor}.`);
        expect(devDependencies.typescript).toMatch(/^\^7\./);
        expect(scripts.typecheck).toBe('tsc --noEmit');
        expect(scripts.build).toContain('tsc');
      } else {
        expect(devDependencies['@types/node']).toBeUndefined();
        expect(devDependencies.typescript).toBeUndefined();
        expect(files.some((file) => file.endsWith('.ts'))).toBe(false);
      }

      expect(has('AGENTS.md') || has('CLAUDE.md')).toBe(false);
      expect(has('.agents')).toBe(false);
      if (!inDocker) expect(read('api/README.md')).toContain(`${pm} run dev`);
      expect(read('api/README.md').includes(`${pm} run db:migrate`)).toBe(db === 'pg');
      expect(read(`api/src/server.${language}`).includes(`${pm} run db:migrate`)).toBe(
        db === 'pg' && auth && !inDocker,
      );
      expect(read('api/README.md').includes('POST /users/register')).toBe(auth);
      expect(has('compose.yaml')).toBe(Boolean(docker));
      expect(has('Dockerfile')).toBe(inDocker);
      expect(has('.dockerignore')).toBe(inDocker);
      if (docker) {
        expect(read('api/compose.yaml')).toContain(
          db === 'pg' ? 'image: postgres:' : 'image: mongo:',
        );
        expect(read('api/README.md')).toContain(steps.slice(1).join('\n'));
        expect(read('api/README.md')).toContain('docker compose down');
        if (inDocker) {
          checkServerContainer({ db, pm, auth, key, language });
        } else {
          expect(read(`api/src/server.${language}`)).toContain('docker compose up -d --wait');
          expect(read('api/compose.yaml')).not.toContain('  server:');
          expect(read('api/compose.yaml')).toContain(
            db === 'pg' ? '127.0.0.1:5432:5432' : '127.0.0.1:27017:27017',
          );
        }
      } else if (key) {
        expect(read('api/README.md')).toContain(`Set \`${key}\` in \`.env\``);
      }
      if (key && !inDocker) {
        const local =
          db === 'pg'
            ? 'postgres://postgres:postgres@127.0.0.1:5432/app'
            : 'mongodb://127.0.0.1:27017/app';
        for (const file of ['api/.env', 'api/.env.example']) {
          expect(read(file).split('\n')).toContain(`${key}=${docker ? local : ''}`);
        }
      }
      expect(has('.env')).toBe(db !== 'no-db');
      expect(has('src/db')).toBe(db !== 'no-db');
      expect(has('src/routes')).toBe(auth);
      expect(has(`src/db/users.${language}`)).toBe(auth);
      expect(has('drizzle/0000_users.sql')).toBe(auth && db === 'pg');
      expect(has('drizzle/.gitkeep')).toBe(inDocker && db === 'pg' && !auth);
      expect(Boolean(dependencies.mongoose)).toBe(db === 'mongo');
      expect(Boolean(dependencies['drizzle-orm'])).toBe(db === 'pg');
      for (const dep of ['jsonwebtoken', 'bcrypt', 'cookie-parser', 'express-rate-limit']) {
        expect(Boolean(dependencies[dep]), dep).toBe(auth);
      }
      for (const dep of ['@types/jsonwebtoken', '@types/bcrypt', '@types/cookie-parser']) {
        expect(Boolean(devDependencies[dep]), dep).toBe(auth && language === 'ts');
      }
      expect(read('api/.gitignore')).toContain('.env\n');
      expect(read('api/.env.example').includes('JWT_SECRET')).toBe(auth);
      if (auth) {
        expect(read('api/.env')).toMatch(/^JWT_SECRET=[a-f0-9]{64}$/m);
        expect(read('api/.env.example')).toMatch(/^JWT_SECRET=$/m);
        expect(result.stdout).not.toMatch(/[a-f0-9]{64}/);
      }
      for (const file of files) {
        if (fs.statSync(path.join(cwd, 'api', file)).isFile()) {
          const content = read(path.join('api', file));
          expect(content, file).not.toMatch(/{{[#/\w-]+}}/);
          if (!auth)
            expect(content, file).not.toMatch(/JWT_SECRET|\/users\b|usersTable|passwordHash/);
          if (!docker) expect(content, file).not.toMatch(/docker|compose|postgres:postgres@/i);
        }
      }
    });
  });
});

describe('learning command line', () => {
  it('creates a minimal JavaScript lesson without the production stack or health URL', () => {
    const result = run(['--learning', '-y']);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Minimal server · JavaScript');
    expect(result.stdout).toContain('GET http://127.0.0.1:3001/');
    expect(result.stdout).not.toContain('/health');
    expect(read('backend/src/server.js')).toContain('Hello Express!');
    expect(fs.readdirSync(path.join(cwd, 'backend/src'))).toEqual(['server.js']);
    expect(read('backend/.nvmrc')).toBe(process.versions.node + '\n');
  });

  it('requires no other flags for a named in-memory lesson and respects environment defaults', () => {
    const result = run(['My Lesson', '--learning', '--preset=http'], { BUBBLES_PM: 'bun' });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('bun install\n  bun run dev');
    expect(JSON.parse(read('My Lesson/package.json')).name).toBe('my-lesson');
    expect(read('My Lesson/src/server.js')).toContain("app.post('/notes'");
  });

  it('takes the first matching database lesson with -y and orders migrations explicitly', () => {
    const result = run(['notes', '--learning', '--pg', '-y', '--ts', '--node', '22']);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Database · TypeScript · PostgreSQL');
    expect(result.stdout).toContain('Copy .env.example to .env');
    expect(result.stdout).toContain('Set DATABASE_URL in .env');
    expect(result.stdout).toMatch(
      /db:generate\s+# Review the SQL in drizzle\/\s+npm run db:migrate\s+npm run dev/,
    );
    expect(read('notes/src/routes/notes.ts')).not.toContain('/:id');
    expect(read('notes/.nvmrc')).toBe('22\n');
    expect(JSON.parse(read('notes/package.json')).devDependencies['@types/node']).toMatch(
      /^\^22\./,
    );
  });

  it('respects manual Node switching and existing destinations in a lesson', () => {
    const node = currentMajor === '24' ? '26' : '24';
    const result = run(['lesson', '--learning', '--preset', 'routing', '--node', node], {
      PATH: '',
      BUBBLES_SKIP_INSTALL: '0',
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('nvm install\n  npm install\n  npm run dev');
    const server = read('lesson/src/server.js');
    expect(run(['lesson', '--learning', '-y']).status).toBe(1);
    expect(read('lesson/src/server.js')).toBe(server);
  });

  it.each([
    [['--preset', 'minimal'], /--preset requires --learning/],
    [['--learning'], /--preset.*--yes/],
    [['--learning', '--preset='], /Unknown learning preset/],
    [['--learning', '--preset=missing'], /Unknown learning preset.*minimal.*crud/],
    [['--learning', '--preset=database'], /needs a database.*--pg or --mongo/],
    [['--learning', '-y', '--preset=crud'], /needs a database.*--pg or --mongo/],
    [['--learning', '--preset=crud', '--no-db'], /cannot use --no-db/],
    [['--learning', '--preset=http', '--pg'], /cannot use --pg/],
    [['--learning', '--preset=routing', '--mongo'], /cannot use --mongo/],
    ...['--auth', '--no-auth', '--docker', '--docker-server', '--agents', '--claude'].map(
      (flag) => [['--learning', '-y', flag], /standard starter option/],
    ),
  ])('rejects invalid lesson arguments before writing %j', (args, message) => {
    const result = run(['lesson', ...args]);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(message);
    expect(fs.readdirSync(cwd)).toEqual([]);
  });
});

describe('command line', () => {
  it('prints accurate help and version without starting a project', () => {
    const { stdout, status } = run(['--help']);
    expect(status).toBe(0);
    expect(stdout).toContain("Bubbles' Express Generator");
    expect(stdout).toContain('npx bubbles-express-generator');
    expect(stdout).toContain('--auth');
    expect(stdout).toContain('--no-auth');
    expect(stdout).toContain('--docker');
    expect(stdout).toContain('--docker-server');
    expect(stdout).toContain('--node');
    expect(stdout).toContain('--learning');
    expect(stdout).toContain('--preset');
    expect(stdout).toContain('minimal, http, routing, middleware, database, crud');
    expect(stdout).toContain('--agents');
    expect(stdout).not.toContain('CLAUDE.md');
    expect(stdout).toContain('--skip-install');
    expect(stdout).not.toMatch(/╔|╗|╚|╝|═|║/);
    const pkg = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../package.json')));
    expect(run(['-v']).stdout.trim()).toBe(pkg.version);
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it('accepts defaults without needing credentials or a package manager flag', () => {
    const result = run(['-y', '--skip-install'], { BUBBLES_SKIP_INSTALL: '0' });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('npm install');
    expect(read('backend/src/app.ts')).not.toContain('/users');
    expect(read('backend/src/config/env.ts')).not.toMatch(/JWT_SECRET|DATABASE_URL|MONGO_DB_URI/);
  });

  it('only adds Compose with an explicit opt-in in unattended mode', () => {
    expect(run(['external', '-y', '--pg']).status).toBe(0);
    expect(fs.existsSync(path.join(cwd, 'external/compose.yaml'))).toBe(false);
    expect(run(['local', '-y', '--pg', '--docker'], { PATH: '' }).status).toBe(0);
    expect(read('local/compose.yaml')).toContain('image: postgres:');
  });

  it.each(['npm', 'bun'])('leaves installation and Node selection to the %s container', (pm) => {
    const other = currentMajor === '24' ? '26' : '24';
    const flags = [
      'api',
      '-y',
      '--pg',
      '--auth',
      '--docker',
      '--docker-server',
      '--pm',
      pm,
      '--node',
      other,
    ];
    const result = run(flags, { BUBBLES_SKIP_INSTALL: '0', PATH: '' });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toMatch(
      /Installing dependencies|nvm install|npm install|bun install|run dev|db:migrate/,
    );
    expect(result.stdout).toContain('docker compose up --build -d --wait');
    expect(read('api/Dockerfile')).toContain(`FROM node:${other}-bookworm-slim`);
    expect(fs.existsSync(path.join(cwd, 'api/node_modules'))).toBe(false);
  });

  it.each(['pg', 'mongo'])('keeps --%s account-free with -y, including with Docker', (db) => {
    for (const [name, ...extras] of [['basic'], ['local', '--docker'], ['explicit', '--no-auth']]) {
      const result = run([name, '-y', `--${db}`, ...extras]);
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).not.toMatch(/Auth|db:migrate/);
      expect(read(`${name}/.env`)).not.toContain('JWT_SECRET');
      expect(read(`${name}/src/app.ts`)).not.toContain('/users');
    }
  });

  it.each([
    ['22', '22', '^22.18.0'],
    ['v22.18.0', '22.18.0', '^22.18.0'],
    ['24', '24', '^24.0.0'],
    ['26.0.0', '26.0.0', '^26.0.0'],
    ['current', process.versions.node, currentMajor === '22' ? '^22.18.0' : `^${currentMajor}.0.0`],
  ])('aligns the runtime, types and instructions for --node %s', (input, pin, engine) => {
    const result = run(['api', '-y', `--node=${input}`]);
    expect(result.status, result.stderr).toBe(0);
    const pkg = JSON.parse(read('api/package.json'));
    expect(read('api/.nvmrc')).toBe(pin + '\n');
    expect(pkg.engines.node).toBe(engine);
    expect(pkg.devDependencies['@types/node']).toMatch(`^${pin.split('.')[0]}.`);
    expect(read('api/README.md')).toContain(`Node.js ${pin}`);
    expect(result.stdout).toContain(`Node ${pin}`);
    expect(result.stdout.includes('nvm install')).toBe(
      ![currentMajor, process.versions.node].includes(pin),
    );
  });

  it('waits for the selected Node version before running npm', () => {
    const other = currentMajor === '24' ? '26' : '24';
    const result = run(['api', '-y', '--node', other], { BUBBLES_SKIP_INSTALL: '0', PATH: '' });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).not.toContain('Installing dependencies');
    expect(result.stdout).toContain('cd api\n  nvm install\n  npm install\n  npm run dev');
    expect(fs.existsSync(path.join(cwd, 'api/node_modules'))).toBe(false);
  });

  it('preserves nested paths, quotes spaces and normalizes package names', () => {
    const result = run(['services/My API', '--yes', '--pm=bun'], { BUBBLES_PM: 'npm' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      process.platform === 'win32' ? 'cd "services\\My API"' : "cd 'services/My API'",
    );
    expect(result.stdout).toContain('bun install');
    expect(JSON.parse(read('services/My API/package.json')).name).toBe('my-api');
  });

  it('creates in place alongside Git metadata and omits the cd step', () => {
    fs.mkdirSync(path.join(cwd, '.git'));
    fs.writeFileSync(path.join(cwd, '.git/HEAD'), 'untouched');
    const result = run(['.', '--js', '--pg'], { BUBBLES_PM: 'npm' });
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('cd ');
    expect(read('.git/HEAD')).toBe('untouched');
    expect(JSON.parse(read('package.json')).name).toBe(path.basename(cwd).toLowerCase());
  });

  it('uses independent secrets and a single language-neutral instructions file', () => {
    expect(run(['one', '-y', '--mongo', '--auth', '--agents']).status).toBe(0);
    expect(run(['two', '-y', '--pg', '--auth', '--js', '--claude', '--agents']).status).toBe(0);
    const secret = (name) => read(`${name}/.env`).match(/^JWT_SECRET=(.+)$/m)[1];
    expect(secret('one')).not.toBe(secret('two'));
    for (const project of ['one', 'two']) {
      expect(read(`${project}/AGENTS.md`)).toBe('# Project instructions\n');
      expect(fs.existsSync(path.join(cwd, project, 'CLAUDE.md'))).toBe(false);
      expect(fs.existsSync(path.join(cwd, project, '.agents'))).toBe(false);
    }
  });

  it('redirects old --claude invocations to --agents with a migration hint', () => {
    const result = run(['api', '-y', '--claude']);
    expect(result.status).toBe(0);
    expect(result.stderr).toMatch(/--claude is deprecated.*--agents/);
    expect(read('api/AGENTS.md')).toBe('# Project instructions\n');
    expect(fs.existsSync(path.join(cwd, 'api/CLAUDE.md'))).toBe(false);
  });

  it.each([
    [['api', '--ts', '--js', '-y'], /only one/],
    [['api', '--mongo', '--pg', '-y'], /only one/],
    [['api', '--no-db', '--pg', '-y'], /only one/],
    [['api', '--pg', '--auth', '--no-auth', '-y'], /only one of --auth, --no-auth/],
    [['api', '--no-db', '--auth'], /--auth requires --pg or --mongo/],
    [['api', '-y', '--auth'], /--auth requires --pg or --mongo/],
    [['api', '--auth'], /--auth requires --pg or --mongo/],
    [['api', '--no-db', '--docker'], /--docker requires --pg or --mongo/],
    [['api', '-y', '--docker'], /--docker requires --pg or --mongo/],
    [['api', '--docker'], /--docker requires --pg or --mongo/],
    [['api', '--no-db', '--docker-server'], /--docker-server requires --pg or --mongo/],
    [['api', '-y', '--docker-server'], /--docker-server requires --pg or --mongo/],
    [['api', '--js', '--pg'], /requires a package manager/],
    [['api', '--pm=npm'], /--yes/],
    [['api', '--pm', 'pnpm', '-y'], /Invalid package manager/],
    [['api', '--pm=', '-y'], /Invalid package manager/],
    [['api', '--node=22.17.1', '-y'], /Unsupported Node.js/],
    [['api', '--node=20', '-y'], /Unsupported Node.js/],
    [['api', '--node=25', '-y'], /Unsupported Node.js/],
    [['api', '--node=26.0.0-rc.1', '-y'], /Unsupported Node.js/],
    [['api', '--node=24.2', '-y'], /Unsupported Node.js/],
    [['api', '--node=', '-y'], /Unsupported Node.js/],
    [['api', '--typo', '-y'], /Unknown option/],
    [['one', 'two', '--yes'], /one project directory/],
    [[' ', '--yes'], /Enter a project directory/],
    [['..', '--yes'], /parent directory/],
    [['.git/objects', '--yes'], /inside .git/],
  ])('rejects invalid or incomplete inputs %j before writing', (args, reason) => {
    const result = run(args);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(reason);
    expect(fs.readdirSync(cwd)).toEqual([]);
  });

  it('never overwrites existing work in unattended mode, even with -y', () => {
    fs.mkdirSync(path.join(cwd, 'api'));
    fs.writeFileSync(path.join(cwd, 'api/index.js'), 'original');
    for (const args of [
      ['api', '--yes'],
      ['.', '--yes'],
      ['api', '--ts', '--pg', '--pm=npm'],
    ]) {
      const result = run(args);
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/not empty/);
      expect(read('api/index.js')).toBe('original');
    }
  });

  it.skipIf(process.platform === 'win32')('does not follow a target symlink', () => {
    fs.mkdirSync(path.join(cwd, 'original'));
    fs.symlinkSync('original', path.join(cwd, 'link'));
    const result = run(['link', '--yes']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('symlink');
    expect(fs.readdirSync(path.join(cwd, 'original'))).toEqual([]);
  });

  it.skipIf(process.platform === 'win32')(
    'preserves files and reports an installer failure',
    () => {
      fs.writeFileSync(path.join(cwd, 'npm'), '#!/bin/sh\necho "Install failed" >&2\nexit 7\n', {
        mode: 0o755,
      });
      const result = run(['broken', '-y'], { BUBBLES_SKIP_INSTALL: '0', PATH: cwd });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Install failed');
      expect(result.stderr).toContain('cd broken\n  npm install');
      expect(result.stdout).not.toContain('Created');
      expect(read('broken/package.json')).toContain('broken');
    },
  );
});
