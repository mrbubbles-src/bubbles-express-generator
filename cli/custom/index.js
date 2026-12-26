import * as p from '@clack/prompts';

import { chooseTarget, writeProject } from '../project.js';
import { ask, askDirectory, Cancelled, isInteractive } from '../ui.js';
import { checkDestination } from './local.js';
import { manageRegistry, resolveSource, settingsDirectory } from './registry.js';
import { projectFiles, readCatalog, snapshot } from './snapshot.js';
import { limits, manifestFile } from './validation.js';

function reviewNotice() {
  console.warn(
    'Custom source · No official registry. The generator maintainers do not monitor third-party templates.',
  );
  console.warn('Structure checks cannot rule out harmful code. Use at your own risk.');
  console.warn(
    'Review files, scripts and dependencies before trusting the workspace, installing or running it.',
  );
}

async function selectTemplate(source, catalog, item, check, prompt) {
  if (!catalog) {
    const manifest = await source.read(manifestFile, limits.metadata);
    if (manifest) return snapshot(source, '', manifest);
  }
  const items = await readCatalog(source, !catalog);
  if (!item && check) {
    console.log('Registry index only · Template contents have not been checked.');
    if (source.reviewRoot) console.log('Pinned index   --template ' + source.location);
    for (const { name, description } of items) {
      console.log('  ' + name + (description ? ' · ' + description : ''));
    }
    console.log('Keep --check and add --item <name> to inspect one template.');
    return;
  }
  if (!item) {
    if (!prompt)
      throw new Error('Choose a registry item with --item <name>. Use --check to list the index.');
    item = await ask(
      p.select({
        message: 'Which custom template?',
        options: items.map(({ name, description }) => ({
          value: name,
          label: name,
          hint: description,
        })),
      }),
    );
  }
  const selected = items.find(({ name }) => name === item);
  if (!selected)
    throw new Error(
      'Unknown registry item "' + item + '". Use --check without --item to list the index.',
    );
  console.log('Registry item  ' + selected.name + ' · ' + selected.path);
  return { ...(await snapshot(source, selected.path)), item, folder: selected.path };
}

function count(value, label) {
  return value + ' ' + label + (value === 1 ? '' : 's');
}

function summarize({ files, metadata, report, item, folder }, source, check) {
  console.log(
    'Template       ' + metadata.name + (metadata.description ? ' · ' + metadata.description : ''),
  );
  const totals = [
    count(files.size, 'file'),
    count(report.size, 'byte'),
    count(report.scripts, 'script'),
    count(report.dependencies, 'dependency declaration'),
  ];
  console.log('Inspected      ' + totals.join(' · '));
  if (check) {
    for (const name of [...files.keys()].sort()) console.log('  files/' + name);
  }
  if (report.hooks.size) {
    console.warn(
      'Review before installation · ' +
        [...report.hooks].sort().join(', ') +
        ' may run automatically during a later install.',
    );
  }
  if (source.reviewRoot) {
    console.log('Review files   ' + source.reviewRoot + (folder ? '/' + folder : '') + '/files');
    console.log('Pinned source  --template ' + source.location + (item ? ' --item ' + item : ''));
  }
}

/** Custom projects never enter the built-in renderer, installer or generated startup flow. */
export async function runCustom(options) {
  if (options.registry) {
    if (options.registry === 'add') reviewNotice();
    return manageRegistry(options);
  }
  const interactive = isInteractive();
  const prompt = interactive && !options.yes;
  if (!options.project && !options.check && !prompt && !options.yes) {
    throw new Error('Provide a project directory or use --check to inspect the source.');
  }
  reviewNotice();
  const { source, item, catalog, requested } = await resolveSource(options, interactive);
  console.log('Source         ' + (requested || source.location));
  const template = await selectTemplate(source, catalog, item, options.check, prompt);
  if (!template) return;
  summarize(template, source, options.check);
  if (options.check) {
    console.log('Structure checked. No project written, dependencies installed or scripts run.');
    return;
  }

  const project = options.project || (prompt ? await askDirectory('backend') : 'backend');
  const validate = (target) => checkDestination(target, source.localRoot, settingsDirectory());
  const destination = await chooseTarget({ ...options, project }, validate);
  const { target } = destination;
  if (prompt && !source.localRoot) {
    console.log('Destination    ' + target);
    const copy = await ask(
      p.confirm({
        message: 'Copy these files without installing dependencies?',
        initialValue: false,
      }),
    );
    if (!copy) throw new Cancelled('Project setup canceled.');
  }
  if ((await validate(target)) !== target)
    throw new Error('Destination changed. Check the directory and try again.');
  await writeProject(destination, projectFiles(template, target), { staged: true });
  console.log('Copied to ' + target + '. No dependencies installed or scripts run.');
}
