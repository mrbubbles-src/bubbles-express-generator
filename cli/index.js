#!/usr/bin/env node
import { readFile } from 'node:fs/promises';

import { parseOptions } from './options.js';
import { chooseTarget, installDependencies, writeProject } from './project.js';
import { renderProject } from './templates.js';
import { Cancelled, cdCommand, configure, finish, help, withProgress } from './ui.js';

/** Run a single scaffold request. Rendering succeeds before existing files are touched. */
async function main(args) {
  const options = parseOptions(args);
  if (options.help) return help();
  if (options.version) {
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(pkg.version);
    return;
  }

  if (options.template || options.registry) {
    const { runCustom } = await import('./custom/index.js');
    return runCustom(options);
  }

  if (options.claude) console.warn('--claude is deprecated. Using --agents to create AGENTS.md.');
  const config = await configure(options);
  const destination = await chooseTarget(config);
  const { target } = destination;
  const files = await renderProject(target, config);
  await writeProject(destination, files);

  if (!config.skipInstall) {
    try {
      await withProgress(config.pm, () => installDependencies(target, config.pm));
    } catch (error) {
      const retry = [cdCommand(target), `${config.pm} install`].filter(Boolean).join('\n  ');
      throw new Error(`${error.message}\nYour files are ready. Retry with\n  ${retry}`, {
        cause: error,
      });
    }
  }
  finish(target, config);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = error instanceof Cancelled ? 130 : 1;
}
