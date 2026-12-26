import { randomBytes } from 'node:crypto';
import path from 'node:path';

import { addLayer } from './layers.js';
import { addLearning } from './learning.js';
import { databaseKeys, databaseSteps } from './options.js';

/** Derive an npm-safe unscoped name without changing the requested directory. */
export function packageName(target) {
  return (
    path
      .basename(target)
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^[._-]+|[._-]+$/g, '')
      .slice(0, 214) || 'backend'
  );
}

/** Share package metadata, version pinning and the write boundary across built-in projects. */
export async function renderProject(target, config) {
  const name = packageName(target);
  const files = new Map();
  const manifest = {
    name,
    version: '1.0.0',
    private: true,
    type: 'module',
    engines: { node: config.node.engine },
    scripts: {},
    dependencies: {},
    devDependencies: {},
  };
  if (config.learning) await addLearning(files, manifest, config);
  else await addStandard(files, manifest, config);

  // Vite and tsx bring in fsevents, which ships a prebuilt macOS binary.
  const tools = manifest.devDependencies;
  if (config.pm === 'npm' && (tools?.vitest || tools?.['drizzle-kit'])) {
    manifest.allowScripts = { fsevents: false };
  }

  files.set('.nvmrc', config.node.version + '\n');
  files.set('package.json', JSON.stringify(manifest, null, 2) + '\n');
  return files;
}

/** Compose the standard HTTP stack, including optional local services and accounts. */
async function addStandard(files, manifest, { language, db, auth, docker, pm, node, agents }) {
  const name = manifest.name;
  const flags = new Set([language, db, pm]);
  const layers = ['base', language];
  if (db !== 'no-db') {
    flags.add('db');
    if (!docker) flags.add('existingDb');
    layers.push(db);
    if (auth) layers.push(`${language}-${db}`);
    if (docker) layers.push('docker');
    if (docker === 'server') {
      layers.push('docker-server');
      flags.add('dockerServer');
      flags.add(`server-${db}`);
      if (db === 'pg' && auth) flags.add('dockerMigrate');
      // Create the bind mount as the project owner before Docker can create it as root.
      if (db === 'pg' && !auth) files.set('drizzle/.gitkeep', '');
    } else if (docker) {
      flags.add('dockerDb');
      flags.add(`docker-${db}`);
    }
  }
  if (docker !== 'server') flags.add('localServer');
  flags.add(auth ? 'auth' : 'no-auth');
  if (language === 'ts') flags.add(pm === 'npm' ? 'nodeBuild' : 'bunTs');
  const steps = databaseSteps({ db, docker, auth, pm });
  if (steps.length) flags.add('dbCommands');
  const values = {
    name,
    pm,
    run: docker === 'server' ? `docker compose exec server ${pm} run` : `${pm} run`,
    ext: language,
    node: node.version,
    nodeTypes: node.types,
    dbKey: databaseKeys[db],
    dbSteps: steps.join('\n'),
    dbHint:
      docker === 'server'
        ? ' Check the database logs with docker compose logs db.'
        : steps.length
          ? ` For initial setup, run ${steps.join(' && ')}.`
          : '',
  };
  for (const layer of layers) await addLayer(layer, files, manifest, flags, values);

  if (pm === 'bun') {
    manifest.scripts.dev = `bun --watch src/server.${language}`;
    manifest.scripts.start = `bun src/server.${language}`;
    manifest.scripts.test = 'bunx vitest run';
    manifest.scripts['test:watch'] = 'bunx vitest';
  }

  if (db !== 'no-db') {
    const sample = files.get('.env.example');
    files.set(
      '.env',
      auth
        ? sample.replace('JWT_SECRET=', `JWT_SECRET=${randomBytes(32).toString('hex')}`)
        : sample,
    );
  }
  if (agents) await addLayer('agent-instructions', files, manifest, flags, values);
}
