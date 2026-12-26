import fs from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

import { openGitHub, parseGitHub } from './github.js';
import { openLocal, readRegular } from './local.js';
import { readCatalog } from './snapshot.js';
import { jsonObject, limits, printable, validSlug } from './validation.js';

export function settingsDirectory() {
  return path.join(homedir(), '.config', 'bubbles-express-generator');
}

function aliasName(alias) {
  if (!alias.startsWith('@') || !validSlug(alias.slice(1))) {
    throw new Error(
      'Use an alias such as @team with lowercase letters, digits, hyphens or underscores.',
    );
  }
  return alias.slice(1);
}

function parseSource(source) {
  if (!printable(source) || source.startsWith('@'))
    throw new Error('Use a local folder or GitHub source.');
  if (source.startsWith('github:') || source.startsWith('https:')) return parseGitHub(source);
  const drive = process.platform === 'win32' && /^[a-z]:[\\/]/i.test(source);
  if ((!drive && source.includes(':')) || /^[\\/]{2}/.test(source) || source.startsWith('git@')) {
    throw new Error(
      'Unsupported source. Use a local directory or github:owner/repository[/folder][#ref].',
    );
  }
}

async function settings(create = false) {
  const directory = path.join(settingsDirectory(), 'registries');
  if (create) await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const stat = await fs.lstat(directory).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!stat) return;
  if (!stat.isDirectory()) throw new Error('Registry settings must be a regular directory.');
  return fs.realpath(directory);
}

async function loadAlias(alias, directory) {
  const name = aliasName(alias);
  const bytes =
    directory && (await readRegular(path.join(directory, name + '.json'), alias, limits.metadata));
  if (!bytes)
    throw new Error(
      'Unknown registry ' + alias + '. Use registry list or registry add to configure it locally.',
    );
  const saved = jsonObject(bytes, alias);
  const remote = parseSource(saved.source);
  if (
    Object.keys(saved).length !== 1 ||
    (remote ? !remote.pinned : !path.isAbsolute(saved.source))
  ) {
    throw new Error('Invalid settings for ' + alias + '. Remove and add this alias again.');
  }
  return saved.source;
}

/** Resolve local shortcuts without any default registry or fallback search. */
export async function resolveSource({ template, item, check, yes }, interactive) {
  const alias = template.startsWith('@');
  if (alias) {
    const [name, selected, ...extra] = template.split('/');
    if (extra.length || selected === '' || (selected && item)) {
      throw new Error('Use either --template @alias/item or --template @alias --item name.');
    }
    item ??= selected;
    template = await loadAlias(name, await settings());
  }
  if (item && !validSlug(item)) throw new Error('Use a lowercase --item name from the registry.');
  const remote = parseSource(template);
  if (remote && !check && (yes || !interactive) && !(yes && remote.pinned)) {
    throw new Error(
      'Unattended GitHub copies require --yes and a full 40-character commit ID. Use --check first.',
    );
  }
  const source = remote ? await openGitHub(remote) : await openLocal(template);
  return { source, item, catalog: alias || Boolean(item), requested: remote && template };
}

/** Store a single verified index location per alias. Only add contacts a remote source. */
export async function manageRegistry({ registry, alias, source }) {
  const directory = await settings();
  if (registry === 'list') {
    const names = directory
      ? (await fs.readdir(directory)).filter((name) => name.endsWith('.json')).sort()
      : [];
    if (!names.length) console.log('No saved registries. There is no official registry.');
    for (const name of names) {
      const key = '@' + name.slice(0, -5);
      const value = await loadAlias(key, directory);
      console.log(key + '  ' + value);
    }
    return;
  }

  const filename = aliasName(alias) + '.json';
  const unknown = 'Unknown registry ' + alias + '. See registry list.';
  if (registry === 'remove') {
    if (!directory) throw new Error(unknown);
    try {
      await fs.unlink(path.join(directory, filename));
    } catch (error) {
      if (error.code === 'ENOENT') throw new Error(unknown, { cause: error });
      throw error;
    }
    console.log('Removed the local alias ' + alias + '. The source is unchanged.');
    return;
  }

  const duplicate = alias + ' already exists. Review registry list and remove the old alias first.';
  if (directory) {
    const existing = await fs.lstat(path.join(directory, filename)).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    if (existing) throw new Error(duplicate);
  }
  const remote = parseSource(source);
  const location = remote ? await openGitHub(remote) : await openLocal(source);
  const items = await readCatalog(location);
  const folder = directory ?? (await settings(true));
  try {
    await fs.writeFile(
      path.join(folder, filename),
      JSON.stringify({ source: location.location }) + '\n',
      { flag: 'wx', mode: 0o600 },
    );
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(duplicate, { cause: error });
    throw error;
  }
  console.log('Saved ' + alias + ' locally for ' + location.location);
  const count = items.length === 1 ? '1 template' : items.length + ' templates';
  console.log('Checked the index only. ' + count + ' listed. No template contents reviewed.');
}
