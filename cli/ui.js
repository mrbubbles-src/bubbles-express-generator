import path from 'node:path';
import { stdin, stdout } from 'node:process';
import { styleText } from 'node:util';
import * as p from '@clack/prompts';

import { learningStages } from './learning.js';
import { createMenu } from './menu.js';
import { detectNode, nodeMajors, nodeTarget, resolveNode } from './node-version.js';
import { databaseKeys, databases, databaseSteps, languages } from './options.js';

/** Read both stream capabilities so piped invocations never try to prompt. */
export function isInteractive() {
  return Boolean(stdin.isTTY && stdout.isTTY);
}

const mark = p.unicode === false ? 'o O' : '◦ ○ ◯';
const brand = `${styleText('cyan', mark)}  ${styleText('bold', "Bubbles' Express Generator")}`;

export class Cancelled extends Error {}

/** Print the flag reference and copyable invocations without entering the wizard. */
export function help() {
  console.log(`${brand}

Usage
  npx bubbles-express-generator [directory|.] [flags]
  bunx --bun bubbles-express-generator [directory|.] [flags]

  Press ? in standard or learning menus to show or hide Shellby's tips.

Flags
  -y, --yes          Fill missing choices (directory: backend), never overwrite
  --ts, --js         TypeScript (standard default) or JavaScript (learning default)
  --no-db            HTTP only (default)
  --pg, --mongo      PostgreSQL + Drizzle or MongoDB + Mongoose
  --auth             Add user accounts to a PostgreSQL or MongoDB starter
  --no-auth          Explicitly skip user accounts (default)
  --docker           Add Compose for the database only (--pg or --mongo)
  --docker-server    Add Compose for both the database and Express
  --pm <npm|bun>     Package manager (defaults to the current runtime)
  --node <version>   current (default), 22 (22.18+), 24, 26 or an exact version
  --agents           Add AGENTS.md with just a project heading (standard only)
  --skip-install     Write files without installing dependencies
  -v, --version      Show the installed version
  -h, --help         Show this help

Learning mode
  --learning         Pick a local Express lesson (-y starts at minimal)
  --preset <stage>   ${learningStages.map(({ value }) => value).join(', ')}
                     database and crud need --pg or --mongo when unattended

Custom templates
  --template <source>  Local directory, github:owner/repo[/folder][#ref],
                       GitHub folder URL or a local @alias[/item]
  --item <name>        Select a template from a registry
  --check              Inspect a source without creating a project
  registry add @alias <source>    Save a registry on this computer
  registry list                   Show saved aliases and their sources
  registry remove @alias          Forget a saved alias

  No official registry. Anyone can share templates. Use at your own risk.
  Structure checks cannot guarantee safety. Review files, dependencies and
  scripts before trusting a workspace, installing or running code.
  No automatic install or script execution. Unattended GitHub copies need
  --yes and a full commit ID. Use --check to resolve the current revision.
  For private GitHub repositories, use a checkout or BUBBLES_GITHUB_TOKEN.

Examples
  npx bubbles-express-generator my-api -y
  npx bubbles-express-generator my-api -y --node 24
  npx bubbles-express-generator my-api -y --pg --docker
  npx bubbles-express-generator my-api -y --mongo --docker-server
  npx bubbles-express-generator lesson --learning --preset routing
  npx bubbles-express-generator notes --learning --preset database --pg --ts
  npx bubbles-express-generator --template ./my-template --check
  npx bubbles-express-generator my-api --template @team/notes
  npx bubbles-express-generator . --js --pg --pm npm
  bunx --bun bubbles-express-generator my-api --ts --mongo --auth --pm bun --skip-install`);
}

/** Convert a cancelled Clack question into a single exit path before any writes. */
export async function ask(question) {
  const answer = await question;
  if (p.isCancel(answer)) throw new Cancelled('Project setup canceled.');
  return answer;
}

/** Ask for a directory, using the suggested name when the user presses Enter. */
export async function askDirectory(suggestion) {
  const name = await ask(
    p.text({
      message: 'Project directory',
      placeholder: suggestion,
      defaultValue: suggestion,
      validate: (value) => (value && !value.trim() ? 'Enter a directory or ".".' : undefined),
    }),
  );
  return name.trim();
}

/** Offer a different release line only when requested or the local Node version is unsupported. */
async function askNode(menu, active) {
  const options = nodeMajors.map((major) => ({
    value: major,
    label: `Node.js ${major}`,
    hint: major === '22' ? '22.18 or newer' : undefined,
    tip: `Write ${major} to .nvmrc. Run nvm install in the project to use that release line.`,
  }));
  if (active) {
    options.unshift({
      value: active.version,
      label: `Node.js ${active.version}`,
      hint: 'current',
      tip: `Pin your current Node.js version (${active.version}) in .nvmrc.`,
    });
  }
  return nodeTarget(await ask(menu.select({ message: 'Node.js version', options })));
}

/** Choose which services Compose should start when Docker is enabled in Extras. */
function askDocker(menu, { db, pm }) {
  const [start] = databaseSteps({ docker: 'server' });
  const local = styleText('yellow', `${pm} run dev`);
  return ask(
    menu.select({
      message: 'What should run in Docker?',
      initialValue: 'database',
      options: [
        {
          value: 'database',
          label: 'Database only',
          hint: 'run Express locally',
          tip: `Docker runs ${databases[db]}.\nStart Express locally with ${local}.`,
        },
        {
          value: 'server',
          label: 'Database and Express server',
          hint: 'two containers',
          tip: `Start both containers with one command.\n${styleText('yellow', start)}`,
        },
      ],
    }),
  );
}

/** Apply the selected features to the project and report whether to ask for a Node version. */
async function askExtras(menu, config, active) {
  const extras = [];
  if (config.db !== 'no-db' && config.auth === undefined) {
    extras.push({
      value: 'auth',
      label: 'User accounts',
      hint: 'register, login, session, logout',
      tip: 'Add sign-up and login routes with cookie sessions. Skip this if nobody needs to log in.',
    });
  }
  if (config.db !== 'no-db' && !config.docker) {
    extras.push({
      value: 'docker',
      label: 'Docker Compose',
      hint: `local ${databases[config.db]}, optional server`,
      tip: 'Next, choose whether Docker runs just the database or also the Express server.',
    });
  }
  if (!config.agents) {
    extras.push({
      value: 'agents',
      label: 'AGENTS.md',
      tip: 'Add a file with just a heading for your own coding assistant instructions.',
    });
  }
  if (active && config.node === undefined) {
    extras.push({
      value: 'node',
      label: 'Change Node.js',
      hint: `using ${active.version}`,
      tip: 'Choose a different Node.js target for this project. Your local install stays unchanged.',
    });
  }
  if (!extras.length) return false;
  const selected = await ask(
    menu.multiselect({
      message: 'Extras',
      options: extras,
      required: false,
      initialValues: [],
    }),
  );
  for (const value of selected) {
    if (value !== 'node' && value !== 'docker') config[value] = true;
  }
  if (selected.includes('docker')) config.docker = await askDocker(menu, config);
  return selected.includes('node');
}

/** Limit the database prompt to working combinations before resolving the project. */
function askDatabase(menu, { learning, auth, docker }) {
  const required = learning || auth || docker;
  function setup(db) {
    if (learning) return `Set ${databaseKeys[db]} in .env.`;
    return docker ? 'Compose will run the database.' : 'You can add Docker in Extras.';
  }
  const tips = {
    'no-db':
      auth === false
        ? 'Want Docker in Extras? Choose PostgreSQL or MongoDB first.'
        : 'Want Docker or user accounts in Extras? Choose PostgreSQL or MongoDB first.',
    pg: `Choose this for SQL tables and migrations. ${setup('pg')}`,
    mongo: `Choose this for document storage. ${setup('mongo')}`,
  };
  const options = Object.entries(databases).map(([value, label]) => ({
    value,
    label,
    hint: { 'no-db': 'start immediately', pg: 'Drizzle ORM', mongo: 'Mongoose' }[value],
    tip: tips[value],
  }));
  return ask(
    menu.select({
      message: 'Database',
      options: options.filter(({ value }) => !required || value !== 'no-db'),
    }),
  );
}

/** Skip npm installation until the selected version is active on the host. */
function withRuntime(config, node, active) {
  config.node = node;
  config.switchNode = node.version !== active?.version && node.version !== active?.major;
  if (config.docker === 'server' || (config.switchNode && config.pm === 'npm')) {
    config.skipInstall = true;
  }
  return config;
}

/** Ask only for the missing lesson choices. Never guess which database to connect to. */
async function configureLearning(options, installed, pm) {
  const menu = createMenu();
  const interactive = !options.yes && isInteractive();
  const choices = learningStages.filter(
    (stage) => !options.db || Boolean(stage.database) === (options.db !== 'no-db'),
  );
  let stage = learningStages.find(({ value }) => value === options.preset);
  if (options.preset !== undefined && !stage) {
    throw new Error(
      `Unknown learning preset. Choose one of: ${learningStages.map((s) => s.value).join(', ')}.`,
    );
  }
  if (stage && !choices.includes(stage)) {
    const fix = stage.database
      ? 'Choose --pg or --mongo.'
      : 'Remove the database flag or choose --preset database.';
    throw new Error(`--preset ${stage.value} cannot use --${options.db}. ${fix}`);
  }
  let project = options.project;
  if (options.yes) {
    project ??= 'backend';
    stage ??= choices[0];
  }
  if (!interactive && (!project || !stage)) {
    throw new Error('Provide a directory and --preset <stage> or use --yes for learning defaults.');
  }
  const active = nodeTarget(installed);
  const node = resolveNode(options.node, installed, pm, interactive);
  if (isInteractive()) p.intro(brand);
  if (interactive) {
    project ??= await askDirectory('backend');
    if (!stage) {
      const selected = await ask(
        menu.select({
          message: 'What should already work?',
          options: choices.map((stage) => ({ ...stage, tip: stage.exercise })),
          initialValue: choices[0].value,
        }),
      );
      stage = choices.find(({ value }) => value === selected);
    }
  }
  let db = options.db;
  if (stage.database && !db) {
    if (!interactive)
      throw new Error(`--preset ${stage.value} needs a database. Add --pg or --mongo.`);
    db = await askDatabase(menu, options);
  }
  const config = {
    ...options,
    project,
    preset: stage.value,
    language: options.language ?? 'js',
    db: db ?? 'no-db',
    pm,
  };
  return withRuntime(config, node ?? (await askNode(menu, active)), active);
}

/** Resolve missing stack choices, skipping all optional prompts for complete commands. */
export async function configure(options, installed = detectNode()) {
  const runtimePm = process.versions.bun ? 'bun' : 'npm';
  if (options.learning) return configureLearning(options, installed, options.pm ?? runtimePm);
  const defaults = {
    project: 'backend',
    language: 'ts',
    db: 'no-db',
    pm: runtimePm,
  };
  const wizard = !options.yes && Object.keys(defaults).some((key) => !options[key]);
  const databaseExtra =
    options.docker === 'server' ? 'docker-server' : ['auth', 'docker'].find((key) => options[key]);
  const canAskDatabase = wizard && isInteractive() && !options.db;
  if (databaseExtra && !canAskDatabase && (!options.db || options.db === 'no-db')) {
    throw new Error(`--${databaseExtra} requires --pg or --mongo.`);
  }
  const active = nodeTarget(installed);
  let node = resolveNode(options.node, installed, options.pm ?? defaults.pm, wizard);
  if (wizard && !isInteractive()) {
    const missing = !options.pm
      ? 'Non-interactive mode requires a package manager (--pm npm|bun or BUBBLES_PM).'
      : 'Provide a directory, --ts or --js, and --no-db, --pg or --mongo.';
    throw new Error(`${missing} Use --yes to accept defaults.`);
  }

  if (isInteractive()) p.intro(brand);
  const config = { ...options };
  if (wizard) {
    const menu = createMenu();
    config.project ??= await askDirectory(defaults.project);
    config.language ??= await ask(
      menu.select({
        message: 'Language',
        options: [
          {
            value: 'ts',
            label: languages.ts,
            tip: 'Catch type errors before you run the server with the typecheck script.',
          },
          {
            value: 'js',
            label: languages.js,
            tip: 'Write plain JavaScript with ES modules. No TypeScript setup needed.',
          },
        ],
      }),
    );
    config.db ??= await askDatabase(menu, config);
    config.pm ??= await ask(
      menu.select({
        message: 'Package manager',
        initialValue: defaults.pm,
        options: [
          {
            value: 'npm',
            tip: 'npm comes with Node.js. Use npm run dev to start the local server.',
          },
          {
            value: 'bun',
            label: 'Bun',
            tip: 'Use Bun to install packages and run the local server with bun run dev.',
          },
        ],
      }),
    );

    const changeNode = await askExtras(menu, config, active);
    if (!node || changeNode) node = await askNode(menu, active);
  } else {
    for (const [key, value] of Object.entries(defaults)) config[key] ??= value;
  }
  config.auth ??= false;
  return withRuntime(config, node, active);
}

/** Resolve a non-empty target with a safe default and a typed guard for the current directory. */
export async function resolveConflict(target, yes) {
  if (!isInteractive() || yes) {
    throw new Error(`Directory is not empty: ${target}. Choose a new directory.`);
  }
  const current = target === process.cwd();
  p.log.warn(`Directory is not empty: ${target}`);
  const action = await ask(
    p.select({
      message: 'How should we continue?',
      options: [
        { value: 'rename', label: 'Use another directory' },
        { value: 'cancel', label: 'Cancel' },
        { value: 'overwrite', label: 'Delete existing files', hint: 'irreversible, keeps .git' },
      ],
    }),
  );
  if (action === 'cancel') throw new Cancelled('Project setup canceled.');
  if (action === 'rename') return askDirectory(`${path.basename(target)}-new`);
  if (current) {
    const token = 'DELETE_CURRENT_DIR';
    const confirmation = await ask(
      p.text({
        message: `Type ${token} to permanently overwrite files in ${target}`,
      }),
    );
    if (confirmation !== token)
      throw new Cancelled('Overwrite confirmation failed. Setup canceled.');
  }
  return null;
}

/** Show progress only while the package manager runs, with plain output for CI and pipes. */
export async function withProgress(pm, install) {
  const spinner = isInteractive()
    ? p.spinner({ indicator: 'timer', frames: ['◦', '○', '◯', '○'] })
    : null;
  const message = `Installing dependencies with ${pm}`;
  if (spinner) spinner.start(message);
  else console.log(message);
  try {
    await install();
    spinner?.stop('Dependencies installed');
  } catch (error) {
    spinner?.error('Installation failed');
    throw error;
  }
}

/** Format a directory as a shell argument for the next-step commands. */
export function cdCommand(target) {
  const relative = path.relative(process.cwd(), target);
  if (!relative) return '';
  const dir = relative.startsWith('-') ? `.${path.sep}${relative}` : relative;
  if (/^[\w./-]+$/.test(dir)) return `cd ${dir}`;
  if (process.platform === 'win32') return `cd "${dir}"`;
  return `cd '${dir.replaceAll("'", "'\\''")}'`;
}

/** Give the user a short stack summary and the exact steps to run this project. */
export function finish(target, config) {
  const { language, db, auth, docker, pm, skipInstall, node, switchNode, learning, preset } =
    config;
  const width = (stdout.columns || 80) - 4;
  const inDocker = docker === 'server';
  const compose = inDocker ? 'Docker (DB + server)' : docker && 'Docker (DB)';
  const lesson = learning && learningStages.find((stage) => stage.value === preset).label;
  const features = [lesson, languages[language], databases[db], auth && 'Auth', compose]
    .filter(Boolean)
    .join(' · ');
  const runtime = `Node ${node.version} · ${pm === 'bun' ? 'Bun' : 'npm'}`;
  const stack = [features, runtime].join(
    features.length + runtime.length + 3 > width ? '\n' : ' · ',
  );
  const steps = [
    cdCommand(target),
    !inDocker && switchNode && 'nvm install',
    !inDocker && skipInstall && `${pm} install`,
    db !== 'no-db' && learning && '# Copy .env.example to .env',
    db !== 'no-db' && !docker && `# Set ${databaseKeys[db]} in .env`,
    ...databaseSteps(config),
    !inDocker && `${pm} run dev`,
  ].filter(Boolean);
  const folder = path.basename(target);
  const divider = folder.length + stack.length + 10 > width ? '\n' : '  ';
  const summary = `Created ${styleText('bold', folder)}${divider}${styleText('dim', stack)}`;
  const heading = !inDocker && switchNode ? 'Next steps (using nvm)' : 'Next steps';
  const commands = steps
    .map((step) => `  ${styleText(step.startsWith('#') ? 'yellow' : 'cyan', step)}`)
    .join('\n');
  const check = learning ? 'GET http://127.0.0.1:3001/' : 'GET http://localhost:3001/health';
  if (isInteractive()) {
    p.log.success(summary);
    p.log.message(`${styleText('bold', heading)}\n${commands}`);
    p.outro(check);
  } else {
    console.log(`${summary}\n\n${heading}\n${commands}\n\n${check}`);
  }
}
