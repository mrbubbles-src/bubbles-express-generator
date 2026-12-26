import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { resolveConflict } from './ui.js';

/** Resolve an existing target to its real directory before allowing an overwrite. */
async function inspectTarget(project) {
  const target = path.resolve(project);
  if (/\p{Cc}/u.test(target)) throw new Error('Invalid project directory.');
  if (target.split(path.sep).includes('.git')) {
    throw new Error('Cannot create a project inside .git.');
  }
  const stat = await fs.lstat(target).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!stat) return { target, entries: [] };
  if (!stat.isDirectory()) {
    throw new Error(
      `The target must be a directory. Files and symlinks are unsupported: ${target}`,
    );
  }

  const real = await fs.realpath(target);
  const cwd = process.cwd();
  if (real === path.parse(real).root || real === homedir() || cwd.startsWith(real + path.sep)) {
    throw new Error(`Cannot replace a home, root or parent directory: ${real}`);
  }
  const entries = (await fs.readdir(real)).filter((name) => name !== '.git');
  return { target: real, entries };
}

/** Return a confirmed directory and its original contents, allowing repeated renames. */
export async function chooseTarget({ project, yes }, validate) {
  for (;;) {
    const inspected = await inspectTarget(project);
    const { entries } = inspected;
    const target = validate ? await validate(inspected.target) : inspected.target;
    if (!entries.length) return { target, entries };
    const replacement = await resolveConflict(target, yes);
    if (!replacement) return { target, entries };
    project = replacement;
  }
}

/** Write a rendered file map into an empty directory, refusing to replace unexpected files. */
async function writeFiles(target, files) {
  for (const [filename, contents] of files) {
    const destination = path.resolve(target, filename);
    const relative = path.relative(target, destination);
    if (
      !relative ||
      path.isAbsolute(relative) ||
      relative === '..' ||
      relative.startsWith('..' + path.sep)
    ) {
      throw new Error('Invalid project output path. Choose a file inside the destination.');
    }
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, contents, {
      flag: 'wx',
      mode: filename === '.env' ? 0o600 : 0o644,
    });
  }
}

/** Also stage untrusted snapshots in new directories. Clean up only empty folders we created. */
export async function writeProject({ target, entries }, files, { staged = false } = {}) {
  if (!entries.length && !staged) return writeFiles(target, files);
  const firstCreated = staged ? await fs.mkdir(target, { recursive: true }) : undefined;
  try {
    if (staged && (await inspectTarget(target)).target !== target) {
      throw new Error('The destination path changed during setup. Check it and try again.');
    }
    await replaceFiles(target, entries, files);
  } catch (error) {
    if (firstCreated) {
      let folder = target;
      while (folder !== path.dirname(firstCreated)) {
        try {
          await fs.rmdir(folder);
        } catch {
          break;
        }
        folder = path.dirname(folder);
      }
    }
    throw error;
  }
}

/** Stage confirmed replacements on the same filesystem and undo completed moves if one fails. */
async function replaceFiles(target, entries, files) {
  const stage = await fs.mkdtemp(path.join(target, '.bubbles-'));
  const next = path.join(stage, 'next');
  const previous = path.join(stage, 'previous');
  const moved = [];
  let keepStage = false;
  try {
    await writeFiles(next, files);
    await fs.mkdir(previous);
    const current = (await fs.readdir(target)).filter(
      (name) => name !== '.git' && name !== path.basename(stage),
    );
    if (current.length !== entries.length || current.some((name) => !entries.includes(name))) {
      throw new Error('The directory changed during setup. Review its contents and try again.');
    }

    for (const [source, destination] of [
      [target, previous],
      [next, target],
    ]) {
      const names = source === target ? entries : await fs.readdir(next);
      for (const name of names) {
        const from = path.join(source, name);
        const to = path.join(destination, name);
        await fs.rename(from, to);
        moved.push([from, to]);
      }
    }
  } catch (error) {
    try {
      for (const [from, to] of moved.reverse()) await fs.rename(to, from);
    } catch (restoreError) {
      keepStage = true;
      throw new AggregateError(
        [error, restoreError],
        `Could not restore every file. Check ${stage} for backups.`,
        { cause: restoreError },
      );
    }
    throw error;
  } finally {
    if (!keepStage) await fs.rm(stage, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** Run the selected installer in the new directory, keeping actionable diagnostics on failure. */
export async function installDependencies(target, pm) {
  try {
    const windows = process.platform === 'win32';
    const command = windows ? 'cmd.exe' : pm;
    const args = windows ? ['/d', '/c', pm, 'install'] : ['install'];
    await promisify(execFile)(command, args, {
      cwd: target,
      maxBuffer: 8 * 1024 * 1024,
    });
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`${pm} is not installed or missing from PATH.`, { cause: error });
    }
    const details = error.stderr?.trim() || error.stdout?.trim() || error.message;
    throw new Error(`${pm} install failed.\n${details}`, { cause: error });
  }
}
