import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..', 'templates');
const ignored = new Set([
  '.git',
  'node_modules',
  'dist',
  'coverage',
  '.DS_Store',
  'package-lock.json',
  'bun.lock',
  'bun.lockb',
]);

/** Keep selected sections of a template and expand plain text values. Sections do not nest. */
function render(text, flags, values) {
  const section =
    /^[ \t]*(?:\/\/ )?{{#([\w-]+)}}\r?\n([\s\S]*?)^[ \t]*(?:\/\/ )?{{\/\1}}(?:\r?\n|$)/gm;
  const content = text
    .replace(section, (_, key, block) => (flags.has(key) ? block : ''))
    .replace(/{{(\w+)}}/g, (token, key) => (Object.hasOwn(values, key) ? values[key] : token));
  if (/{{[#/\w-]+}}/.test(content)) throw new Error('Unresolved template placeholder.');
  return content;
}

/** Read a single built-in file without including the rest of its layer. */
export async function readTemplate(file, flags, values) {
  return render(await readFile(path.join(root, file), 'utf8'), flags, values);
}

/** Merge a layer's manifest and render only the files enabled by the selected features. */
export async function addLayer(layer, files, manifest, flags, values) {
  const directory = path.join(root, layer);
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const source = path.join(entry.parentPath, entry.name);
    const relative = path.relative(directory, source);
    if (relative.split(path.sep).some((part) => ignored.has(part))) continue;
    if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
    if (relative.startsWith('auth' + path.sep) && !flags.has('auth')) continue;
    const filename = relative.replace(/^auth[/\\]/, '').replace(/\.js$/, '.' + values.ext);
    const content = render(await readFile(source, 'utf8'), flags, values);

    if (filename === 'package.json') {
      const fragment = JSON.parse(content);
      if (fragment.overrides) manifest.overrides = fragment.overrides;
      for (const key of ['scripts', 'dependencies', 'devDependencies']) {
        Object.assign(manifest[key], fragment[key]);
      }
    } else {
      files.set(filename === 'gitignore' ? '.gitignore' : filename, content);
    }
  }
}
