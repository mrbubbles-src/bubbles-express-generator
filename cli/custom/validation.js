import { TextDecoder } from 'node:util';

export const manifestFile = 'bubbles.template.json';
export const catalogFile = 'bubbles.registry.json';
export const limits = {
  metadata: 64 * 1024,
  entries: 1000,
  depth: 32,
  file: 5 * 1024 * 1024,
  total: 20 * 1024 * 1024,
};

const decoder = new TextDecoder('utf-8', { fatal: true });
const unsafeText = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u;
const reserved = /^(?:con|prn|aux|nul|clock\$|conin\$|conout\$|com[0-9]|lpt[0-9]) *(?:\.|$)/i;
const blocked = new Set([
  '.git',
  '.gitconfig',
  '.gitmodules',
  '.gitattributes',
  '.svn',
  '.hg',
  'node_modules',
  '.npmrc',
  '.yarnrc',
  '.yarnrc.yml',
  '.yarn',
  '.pnpmfile.cjs',
  'pnpmfile.cjs',
  'bunfig.toml',
  '.ssh',
  '.aws',
  '.netrc',
  '.direnv',
  '.mise.toml',
  'mise.toml',
  '.vscode',
  '.idea',
  '.devcontainer',
  '.devcontainer.json',
  '.husky',
  '.github',
  '.gitlab',
  '.gitlab-ci.yml',
  '.circleci',
  '.gitea',
  'jenkinsfile',
  '.agents',
  '.claude',
  '.claude.json',
  '.codex',
  '.cursor',
  '.cursorrules',
  '.gemini',
  '.mcp.json',
  'agents.md',
  'claude.md',
  'gemini.md',
  'skill.md',
]);

/** Keep remote names, paths and labels on a single, printable terminal line. */
export function printable(text, length = 4096) {
  return typeof text === 'string' && text.length <= length && text.trim() && !unsafeText.test(text);
}

export function validSlug(name) {
  return (
    typeof name === 'string' && /^[a-z0-9][a-z0-9_-]{0,62}$/.test(name) && !reserved.test(name)
  );
}

/** Compare names on a conservative filesystem boundary, including Windows and macOS. */
export function entryKey(name, parent = '') {
  const key = name.normalize('NFKC');
  if (
    !printable(key, 255) ||
    /[<>:"/\\|?*]|[. ]$/.test(key) ||
    reserved.test(key) ||
    key.includes('\uFFFD') ||
    Buffer.byteLength(name) > 255
  ) {
    throw new Error(
      'Invalid template path. Use portable file names without traversal or control characters.',
    );
  }
  const normalized = key.toLowerCase();
  if (normalized.startsWith('.env') && name !== '.env.example') {
    throw new Error(
      'Invalid template at ' +
        parent +
        name +
        '. Remove local settings and use blank values in .env.example.',
    );
  }
  if (
    blocked.has(normalized) ||
    normalized.endsWith('.code-workspace') ||
    /^\.?git~\d/i.test(normalized)
  ) {
    throw new Error(
      'Blocked template entry "' + parent + name + '". Remove this entry before sharing.',
    );
  }
  return key.toUpperCase();
}

/** Catalogs can only address directories below their own root, never URLs or another alias. */
export function checkFolder(folder) {
  if (
    typeof folder !== 'string' ||
    folder.length > 512 ||
    folder.split('/').length > limits.depth
  ) {
    throw new Error('Use a relative template folder up to 32 levels deep.');
  }
  for (const part of folder.split('/')) {
    if (!/^[a-z0-9_-][a-z0-9_.-]*$/i.test(part)) {
      throw new Error(
        'Use relative folder names with letters, digits, dots, underscores or hyphens.',
      );
    }
    entryKey(part);
  }
  return folder;
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Hide malformed JSON content, which can include credentials or terminal sequences. */
export function jsonObject(bytes, filename) {
  let value;
  try {
    value = JSON.parse(decoder.decode(bytes));
  } catch {
    throw new Error('Invalid JSON in ' + filename + '. Use a UTF-8 JSON object without comments.');
  }
  if (!object(value)) throw new Error('Expected a JSON object in ' + filename + '.');
  return value;
}

function fields(data, keys, file) {
  if (Object.keys(data).some((key) => !keys.includes(key))) {
    throw new Error(file + ' has unsupported fields. Allowed fields are ' + keys.join(', ') + '.');
  }
  if ('description' in data && !printable(data.description, 240)) {
    throw new Error(
      file + ' needs a single-line description of up to 240 characters or no description.',
    );
  }
}

function versioned(bytes, file) {
  const value = jsonObject(bytes, file);
  if (value.schemaVersion !== 1) {
    throw new Error(file + ' requires schemaVersion 1 as a number. Check the template format.');
  }
  return value;
}

export function parseManifest(bytes) {
  const data = versioned(bytes, manifestFile);
  fields(data, ['schemaVersion', 'name', 'description'], manifestFile);
  if (!printable(data.name, 100)) {
    throw new Error(manifestFile + ' needs a single-line name of 1 to 100 characters.');
  }
  return data;
}

export function parseCatalog(bytes) {
  const data = versioned(bytes, catalogFile);
  fields(data, ['schemaVersion', 'templates'], catalogFile);
  if (!Array.isArray(data.templates) || !data.templates.length || data.templates.length > 100) {
    throw new Error(catalogFile + ' needs a templates array with 1 to 100 entries.');
  }
  const names = new Set();
  const paths = new Set();
  for (const [index, item] of data.templates.entries()) {
    const where = catalogFile + ' templates[' + index + ']';
    if (!object(item) || !validSlug(item.name)) {
      throw new Error(
        where + ' needs a lowercase name using letters, numbers, underscores or hyphens.',
      );
    }
    fields(item, ['name', 'description', 'path'], where);
    let folder;
    try {
      folder = checkFolder(item.path).toLowerCase();
    } catch (error) {
      throw new Error(where + ' has an invalid path. ' + error.message, { cause: error });
    }
    if (names.has(item.name) || paths.has(folder)) {
      throw new Error(
        where + ' duplicates a name or path. Use a unique name and folder for each template.',
      );
    }
    names.add(item.name);
    paths.add(folder);
  }
  return data.templates;
}

const hooks = new Set([
  'preinstall',
  'install',
  'postinstall',
  'prepublish',
  'preprepare',
  'prepare',
  'postprepare',
  'dependencies',
  'predependencies',
  'postdependencies',
]);

/** Inspect package metadata as data. Never print script bodies, dependency URLs or registry tokens. */
export function inspectPackage(bytes, file, report) {
  const pkg = jsonObject(bytes, 'files/' + file);
  if (file === 'package.json' && 'name' in pkg && pkg.name !== '{{name}}') {
    if (!printable(pkg.name, 214) || !/^(?:@[\w-][\w.-]*\/)?[a-z0-9~-][\w.~-]*$/i.test(pkg.name)) {
      throw new Error(
        'Invalid files/package.json name. Use a fixed package name, omit it or use exactly "{{name}}".',
      );
    }
  }
  for (const key of [
    'scripts',
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'optionalDependencies',
  ]) {
    if (!Object.hasOwn(pkg, key)) continue;
    const entries = pkg[key];
    if (!object(entries) || Object.values(entries).some((v) => typeof v !== 'string')) {
      throw new Error(
        'Invalid files/' + file + ' field ' + key + '. Use an object with string values.',
      );
    }
    if (key === 'scripts') {
      report.scripts += Object.keys(entries).length;
      for (const event of hooks) {
        if (Object.hasOwn(entries, event)) report.hooks.add(event);
      }
    } else {
      report.dependencies += Object.keys(entries).length;
    }
  }
  return pkg;
}
