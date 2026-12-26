import { addLayer, readTemplate } from './layers.js';
import { databaseKeys, databaseSteps } from './options.js';

const persistent = ['routed', 'middleware'];

// Each stage describes what already works. The exercise introduces the next concept.
export const learningStages = [
  {
    value: 'minimal',
    label: 'Minimal server',
    hint: 'GET /',
    layers: [],
    exercise: 'Add a second GET route. What changes if you send an object instead of text?',
  },
  {
    value: 'http',
    label: 'HTTP and JSON',
    hint: 'List and add notes in memory',
    layers: [],
    exercise:
      'Move the notes routes into an Express router. Keep both URLs and status codes working.',
  },
  {
    value: 'routing',
    label: 'Routing',
    hint: 'Router and controller',
    layers: ['routed', 'memory'],
    exercise: 'Move the title check into middleware. Call next() only when the title is valid.',
  },
  {
    value: 'middleware',
    label: 'Middleware',
    hint: 'Validation and error handling',
    layers: ['routed', 'memory', 'middleware'],
    exercise:
      'Send an empty title. Then save a valid note and restart the server. Where did the note go?',
  },
  {
    value: 'database',
    label: 'Database',
    hint: 'Persist notes',
    layers: persistent,
    database: true,
    exercise:
      'Restart the server and list the notes again. Add GET /notes/:id to look up one note.',
  },
  {
    value: 'crud',
    label: 'CRUD',
    hint: 'Read, update and delete by ID',
    layers: persistent,
    database: true,
    exercise:
      'Use PATCH /notes/:id to edit a title, then DELETE the note. Add a limit to GET /notes.',
  },
];

/** Reuse the standard versions while keeping build, logging, testing and account tools out. */
async function addPackages(manifest, flags, values) {
  const { pm, ext } = values;
  const runtime = pm === 'bun' ? 'bun' : 'node';
  const base = JSON.parse(await readTemplate('base/package.json', flags, values));
  manifest.dependencies.express = base.dependencies.express;
  manifest.scripts.dev = `${runtime} --watch src/server.${ext}`;
  manifest.scripts.start = `${runtime} src/server.${ext}`;
  if (ext === 'ts') {
    const ts = JSON.parse(await readTemplate('ts/package.json', flags, values));
    manifest.scripts.typecheck = ts.scripts.typecheck;
    for (const name of ['typescript', '@types/node', '@types/express']) {
      manifest.devDependencies[name] = ts.devDependencies[name];
    }
  }
  if (flags.has('db')) {
    const db = JSON.parse(await readTemplate(`${values.db}/package.json`, flags, values));
    Object.assign(manifest.dependencies, db.dependencies);
    if (values.db === 'pg') {
      manifest.scripts['db:generate'] = db.scripts['db:generate'];
      manifest.scripts['db:migrate'] = db.scripts['db:migrate'];
      manifest.devDependencies['drizzle-kit'] = db.devDependencies['drizzle-kit'];
      manifest.overrides = db.overrides;
    }
  }
  if (!Object.keys(manifest.devDependencies).length) delete manifest.devDependencies;
}

/** Build a small, runnable project from the selected lesson's entry, handlers and storage. */
export async function addLearning(files, manifest, config) {
  const { preset, language, db, node, pm } = config;
  const stage = learningStages.find(({ value }) => value === preset);
  const ts = language === 'ts';
  const flags = new Set([preset, language, db, ...stage.layers]);
  if (stage.database) flags.add('db');
  if (preset !== 'minimal') flags.add('json');
  const values = {
    name: manifest.name,
    node: node.version,
    nodeTypes: node.types,
    pm,
    db,
    dbKey: databaseKeys[db],
    dbSteps: databaseSteps(config).join('\n'),
    ext: language,
    stage: stage.label,
    exercise: stage.exercise,
    notesType: ts ? ': { id: string; title: string }[]' : '',
    handler: ts ? ': RequestHandler' : '',
    idHandler: ts ? ': RequestHandler<{ id: string }>' : '',
    errorHandler: ts ? ': ErrorRequestHandler' : '',
    rowType: ts ? ': { id: number; title: string }' : '',
  };
  await addPackages(manifest, flags, values);
  files.set('.gitignore', await readTemplate('base/gitignore', flags, values));
  const layers = ['common', ...stage.layers];
  if (ts) layers.push('ts');
  if (stage.database) {
    layers.push(db);
    if (preset === 'crud') layers.push('ids');
    files.set('.env.example', `${values.dbKey}=\n`);
    if (db === 'pg') {
      const drizzle = await readTemplate('pg/drizzle.config.js', flags, values);
      files.set(`drizzle.config.${language}`, drizzle);
    }
  }
  for (const layer of layers) {
    await addLayer(`learning/${layer}`, files, manifest, flags, values);
  }
}
