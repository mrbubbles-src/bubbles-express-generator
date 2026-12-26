import { parseArgs } from 'node:util';

export const languages = { ts: 'TypeScript', js: 'JavaScript' };
export const databases = { 'no-db': 'No database', pg: 'PostgreSQL', mongo: 'MongoDB' };
export const databaseKeys = { pg: 'DATABASE_URL', mongo: 'MONGO_DB_URI' };

/** Return the commands for the selected services, including local migrations when needed. */
export function databaseSteps({ db, docker, auth, pm, learning }) {
  if (learning && db === 'pg') {
    return [`${pm} run db:generate`, '# Review the SQL in drizzle/', `${pm} run db:migrate`];
  }
  if (docker === 'server') return ['docker compose up --build -d --wait'];
  const steps = [];
  if (db !== 'no-db' && docker) steps.push('docker compose up -d --wait');
  if (db === 'pg' && auth) steps.push(`${pm} run db:migrate`);
  return steps;
}

/** Read one mutually exclusive flag group. Missing choices are left for the wizard. */
function choice(values, options) {
  const keys = Object.keys(options).filter((key) => values[key]);
  if (keys.length > 1) {
    throw new Error(`Choose only one of ${keys.map((key) => `--${key}`).join(', ')}.`);
  }
  return keys[0];
}

/** Keep custom projects independent of stack defaults, environment settings and installers. */
function templateOptions(values, positionals) {
  const allowed = ['template', 'item', 'check', 'yes', 'skip-install'];
  const conflict = Object.keys(values).find((key) => !allowed.includes(key));
  if (conflict)
    throw new Error(
      `--template cannot be combined with --${conflict}. The template defines its stack.`,
    );
  if (values.template?.length !== 1 || !values.template[0].trim()) {
    throw new Error(
      'Provide exactly one --template <source> for --check, --item or a custom project.',
    );
  }
  if (values.item && (values.item.length !== 1 || !values.item[0].trim())) {
    throw new Error('Choose exactly one --item <name> from the registry.');
  }
  if (values.check && positionals.length) {
    throw new Error('--check only inspects the source. Remove the destination directory.');
  }
  return {
    project: positionals[0]?.trim(),
    template: values.template[0],
    item: values.item?.[0],
    check: Boolean(values.check),
    yes: Boolean(values.yes),
  };
}

/** Reserve the registry subcommands while keeping "registry" usable as a project directory. */
function registryOptions(values, [, action, alias, source, ...rest]) {
  const valid =
    (action === 'list' && alias === undefined) ||
    (action === 'add' && alias && source?.trim() && !rest.length) ||
    (action === 'remove' && alias && source === undefined);
  if (!valid || Object.keys(values).length) {
    throw new Error('Use registry add @alias <source>, registry list or registry remove @alias.');
  }
  return { registry: action, alias, source };
}

/** Parse an argv slice and environment without prompting or touching the filesystem. */
export function parseOptions(args, env = process.env) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      yes: { type: 'boolean', short: 'y' },
      learning: { type: 'boolean' },
      preset: { type: 'string' },
      template: { type: 'string', multiple: true },
      item: { type: 'string', multiple: true },
      check: { type: 'boolean' },
      ts: { type: 'boolean' },
      js: { type: 'boolean' },
      'no-db': { type: 'boolean' },
      pg: { type: 'boolean' },
      mongo: { type: 'boolean' },
      auth: { type: 'boolean' },
      'no-auth': { type: 'boolean' },
      docker: { type: 'boolean' },
      'docker-server': { type: 'boolean' },
      pm: { type: 'string' },
      node: { type: 'string' },
      agents: { type: 'boolean' },
      claude: { type: 'boolean' },
      'skip-install': { type: 'boolean' },
    },
  });
  if (values.help || values.version) return values;
  if (positionals[0] === 'registry' && positionals.length > 1) {
    return registryOptions(values, positionals);
  }
  if (positionals.length > 1) throw new Error('Provide one project directory or ".".');
  if (positionals.length && !positionals[0].trim()) throw new Error('Enter a project directory.');
  if (values.template || values.check || values.item) return templateOptions(values, positionals);
  if (values.auth && values['no-auth']) throw new Error('Choose only one of --auth, --no-auth.');
  if (values.preset !== undefined && !values.learning) {
    throw new Error('--preset requires --learning.');
  }
  if (values.learning) {
    const extra = ['auth', 'no-auth', 'docker', 'docker-server', 'agents', 'claude'].find(
      (key) => values[key],
    );
    if (extra)
      throw new Error(`--${extra} is a standard starter option. Remove it or omit --learning.`);
  }

  const pm = (values.pm ?? (env.BUBBLES_PM?.trim() || undefined))?.trim().toLowerCase();
  if (pm !== undefined && !['npm', 'bun'].includes(pm)) {
    throw new Error('Invalid package manager. Use --pm npm|bun or BUBBLES_PM=npm|bun.');
  }

  return {
    project: positionals[0]?.trim(),
    learning: Boolean(values.learning),
    preset: values.preset,
    language: choice(values, languages),
    db: choice(values, databases),
    pm,
    node: values.node?.trim(),
    yes: values.yes,
    // Leave the choice open for the wizard unless the caller explicitly opted in or out.
    auth: values['no-auth'] ? false : values.auth,
    docker: values['docker-server'] ? 'server' : values.docker ? 'database' : false,
    agents: Boolean(values.agents || values.claude),
    claude: Boolean(values.claude),
    skipInstall: values['skip-install'] || env.BUBBLES_SKIP_INSTALL === '1',
  };
}
