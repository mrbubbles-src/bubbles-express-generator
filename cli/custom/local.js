import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

import { printable } from './validation.js';

async function inspect(file, label, directory) {
  const stat = await fs.lstat(file).catch((error) => {
    if (error.code !== 'ENOENT')
      throw new Error('Cannot read ' + label + '. Check local permissions.');
  });
  if (!stat) return;
  if (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) {
    throw new Error(
      'Invalid ' +
        label +
        '. Use a regular ' +
        (directory ? 'directory' : 'file') +
        ' without links.',
    );
  }
  if ((await fs.realpath(file)) !== file) {
    throw new Error('Unexpected path for ' + label + '. Remove links and check the spelling.');
  }
  return stat;
}

/** Read one bounded, singly linked file from a canonical directory, never a device or pipe. */
export async function readRegular(file, label, limit) {
  const before = await inspect(file, label, false);
  if (!before) return;
  if (before.size > limit) throw new Error(label + ' exceeds the limit of ' + limit + ' bytes.');
  const handle = await fs.open(
    file,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const verify = async () => {
      const current = await handle.stat();
      if (
        !current.isFile() ||
        current.nlink !== 1 ||
        current.dev !== before.dev ||
        current.ino !== before.ino ||
        current.size !== before.size ||
        current.mtimeMs !== before.mtimeMs
      ) {
        throw new Error(label + ' changed during inspection. Retry with a stable source.');
      }
    };
    await verify();
    const buffer = Buffer.alloc(before.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, null);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    await verify();
    if (offset !== before.size) throw new Error('Incomplete read of ' + label + '. Try again.');
    return buffer.subarray(0, offset);
  } finally {
    await handle.close();
  }
}

/** Accept only explicit local directories. Catalog paths are checked one component at a time. */
export async function openLocal(source) {
  const absolute = path.resolve(source);
  const stat = await fs.lstat(absolute).catch(() => undefined);
  if (!stat?.isDirectory())
    throw new Error('Template source must be a readable local directory without links.');
  const root = await fs.realpath(absolute);
  if (!printable(root)) throw new Error('Use a printable local template path.');

  async function directory(relative) {
    const folder = path.join(root, relative);
    if (!(await inspect(folder, relative, true))) {
      throw new Error('Missing ' + relative + '/. Check the template directory structure.');
    }
    return folder;
  }

  return {
    location: root,
    localRoot: root,
    async select(folder) {
      let current = '';
      for (const part of folder.split('/')) {
        current = current ? current + '/' + part : part;
        await directory(current);
      }
    },
    read(relative, limit) {
      return readRegular(path.join(root, relative), relative, limit);
    },
    async *entries(relative) {
      const folder = await directory(relative);
      for await (const entry of await fs.opendir(folder)) {
        if (!entry.isFile() && !entry.isDirectory()) {
          throw new Error(
            'Unsupported entry in ' + relative + '/. Remove links, junctions and special files.',
          );
        }
        yield { name: entry.name, directory: entry.isDirectory() };
      }
    },
  };
}

/** Resolve even a new path below symlinked ancestors before comparing it with the source. */
async function canonicalDestination(target) {
  const tail = [];
  let parent = target;
  for (;;) {
    try {
      return path.join(await fs.realpath(parent), ...tail);
    } catch (error) {
      if (error.code !== 'ENOENT' || parent === path.dirname(parent)) throw error;
      tail.unshift(path.basename(parent));
      parent = path.dirname(parent);
    }
  }
}

function contains(parent, child) {
  const relative = path.relative(parent, child);
  return !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep);
}

export async function checkDestination(target, source, settings) {
  const real = await canonicalDestination(target);
  if (!printable(real) || real.toLowerCase().split(path.sep).includes('.git')) {
    throw new Error('Choose a printable destination outside Git metadata.');
  }
  if (source && (contains(source, real) || contains(real, source))) {
    throw new Error('The local source and destination overlap. Choose separate directories.');
  }
  const config = await canonicalDestination(settings);
  if (contains(real, config) || contains(config, real)) {
    throw new Error('Choose a destination outside the generator configuration.');
  }
  return real;
}
