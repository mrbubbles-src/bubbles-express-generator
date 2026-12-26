import { packageName } from '../templates.js';
import {
  catalogFile,
  entryKey,
  inspectPackage,
  limits,
  manifestFile,
  parseCatalog,
  parseManifest,
} from './validation.js';

export async function readCatalog(source, fallback = false) {
  const bytes = await source.read(catalogFile, limits.metadata);
  if (!bytes && fallback) {
    throw new Error(
      'No ' +
        manifestFile +
        ' or ' +
        catalogFile +
        ' found. Choose the folder containing the manifest.',
    );
  }
  if (!bytes)
    throw new Error(
      'Missing ' +
        catalogFile +
        '. Choose a registry directory or remove --item for a single template.',
    );
  return parseCatalog(bytes);
}

/** Walk only a selected payload, using the same limits and validation for both transports. */
export async function snapshot(source, folder = '', manifest) {
  const prefix = folder ? folder + '/' : '';
  if (folder) await source.select(folder);
  const bytes = manifest ?? (await source.read(prefix + manifestFile, limits.metadata));
  if (!bytes)
    throw new Error(
      'Missing ' + prefix + manifestFile + '. Each item needs its own template manifest.',
    );
  const metadata = parseManifest(bytes);
  const report = { scripts: 0, dependencies: 0, hooks: new Set(), size: 0 };
  const files = new Map();
  let count = 0;
  let pkg;

  async function visit(directory, depth) {
    const names = new Set();
    const relative = prefix + 'files' + (directory ? '/' + directory : '');
    for await (const entry of source.entries(relative)) {
      if (++count > limits.entries || depth > limits.depth) {
        throw new Error('Template too large. Limit files/ to 1,000 entries and 32 levels.');
      }
      const key = entryKey(entry.name, relative + '/');
      const file = directory ? directory + '/' + entry.name : entry.name;
      if (names.has(key)) {
        throw new Error(
          'Conflicting path at files/' + file + '. Use unique names across case and Unicode forms.',
        );
      }
      names.add(key);
      if (entry.directory) {
        await visit(file, depth + 1);
        continue;
      }

      const remaining = Math.min(limits.file, limits.total - report.size);
      const data = await source.read(prefix + 'files/' + file, remaining);
      if (!data) throw new Error('Missing files/' + file + '. Retry with an unchanged source.');
      if (
        data.subarray(0, 64).toString().startsWith('version https://git-lfs.github.com/spec/v1')
      ) {
        throw new Error(
          'Unresolved Git LFS pointer at files/' + file + '. Include the actual file.',
        );
      }
      report.size += data.length;
      if (key === 'PACKAGE.JSON') {
        const info = inspectPackage(data, file, report);
        if (file === 'package.json') pkg = info;
      }
      if (key === 'BINDING.GYP') report.hooks.add('binding.gyp');
      files.set(file, data);
    }
  }

  await visit('', 1);
  if (!pkg)
    throw new Error(
      'Missing files/package.json. Include a root JSON object with that exact filename.',
    );
  return { metadata, files, pkg, report };
}

/** Only an explicit opt-in in the root package name changes the bytes we inspected. */
export function projectFiles({ files, pkg }, target) {
  if (pkg.name !== '{{name}}') return files;
  const output = new Map(files);
  output.set('package.json', JSON.stringify({ ...pkg, name: packageName(target) }, null, 2) + '\n');
  return output;
}
