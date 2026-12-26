import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import * as p from '@clack/prompts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseOptions } from '../cli/options.js';
import { chooseTarget, writeProject } from '../cli/project.js';
import { Cancelled, configure, resolveConflict } from '../cli/ui.js';

vi.mock('node:process', () => ({ stdin: { isTTY: true }, stdout: { isTTY: true } }));
vi.mock('../cli/menu.js', () => ({ createMenu: () => p }));
vi.mock('@clack/prompts', () => ({
  unicode: true,
  text: vi.fn(),
  select: vi.fn(),
  multiselect: vi.fn(),
  intro: vi.fn(),
  log: { warn: vi.fn() },
  isCancel: (value) => typeof value === 'symbol',
}));

describe('learning wizard', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks only for a directory and the completed stage by default', async () => {
    p.text.mockResolvedValueOnce('lesson');
    p.select.mockResolvedValueOnce('routing');
    const config = await configure(parseOptions(['--learning'], {}), '24.6.1');
    expect(p.text).toHaveBeenCalledOnce();
    expect(p.select).toHaveBeenCalledOnce();
    const question = p.select.mock.calls[0][0];
    expect(question.message).toBe('What should already work?');
    expect(question.initialValue).toBe('minimal');
    for (const stage of question.options) expect(stage.tip).toBe(stage.exercise);
    expect(question.options.map((s) => s.value)).toEqual([
      'minimal',
      'http',
      'routing',
      'middleware',
      'database',
      'crud',
    ]);
    expect(p.multiselect).not.toHaveBeenCalled();
    expect(config).toMatchObject({
      project: 'lesson',
      language: 'js',
      preset: 'routing',
      db: 'no-db',
      node: { version: '24.6.1' },
    });
  });

  it('asks for a database only when needed and recovers from unsupported local Node', async () => {
    p.select.mockResolvedValueOnce('crud').mockResolvedValueOnce('pg').mockResolvedValueOnce('24');
    const config = await configure(parseOptions(['notes', '--learning', '--ts'], {}), '20.1.0');
    expect(p.select.mock.calls.map(([q]) => q.message)).toEqual([
      'What should already work?',
      'Database',
      'Node.js version',
    ]);
    expect(p.select.mock.calls[1][0].options.map((s) => s.value)).toEqual(['pg', 'mongo']);
    const [pg, mongo] = p.select.mock.calls[1][0].options;
    expect(pg.tip).toContain('DATABASE_URL');
    expect(mongo.tip).toContain('MONGO_DB_URI');
    expect(pg.tip + mongo.tip).not.toMatch(/Docker|Extras/);
    expect(config).toMatchObject({ preset: 'crud', language: 'ts', db: 'pg', switchNode: true });
    expect(p.multiselect).not.toHaveBeenCalled();
  });

  it.each([
    ['--pg', ['database', 'crud']],
    ['--mongo', ['database', 'crud']],
    ['--no-db', ['minimal', 'http', 'routing', 'middleware']],
  ])('filters choices using %s', async (db, expected) => {
    p.select.mockResolvedValueOnce(expected[0]);
    const config = await configure(parseOptions(['notes', '--learning', db], {}), '24.6.1');
    expect(p.select).toHaveBeenCalledOnce();
    expect(p.select.mock.calls[0][0].options.map((s) => s.value)).toEqual(expected);
    expect(config.db).toBe(db.slice(2));
  });

  it('honors --yes and complete choices without asking about extras', async () => {
    await configure(parseOptions(['--learning', '-y'], {}), '24.6.1');
    await configure(
      parseOptions(['notes', '--learning', '--preset', 'crud', '--mongo'], {}),
      '24.6.1',
    );
    expect(p.text).not.toHaveBeenCalled();
    expect(p.select).not.toHaveBeenCalled();
    expect(p.multiselect).not.toHaveBeenCalled();
  });

  it('cancels while selecting the database', async () => {
    p.select.mockResolvedValueOnce(Symbol('cancel'));
    const options = parseOptions(['notes', '--learning', '--preset=database'], {});
    await expect(configure(options, '24.6.1')).rejects.toThrow(Cancelled);
  });
});

describe('interactive setup', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks only for missing options and combines extras in one selection', async () => {
    p.select.mockResolvedValueOnce('mongo');
    p.multiselect.mockResolvedValueOnce(['agents']);
    const config = await configure(parseOptions(['api', '--js', '--pm', 'bun'], {}));
    expect(p.text).not.toHaveBeenCalled();
    expect(p.select).toHaveBeenCalledTimes(1);
    expect(p.multiselect).toHaveBeenCalledTimes(1);
    expect(p.multiselect.mock.calls[0][0]).toMatchObject({
      initialValues: [],
      options: expect.arrayContaining([
        expect.objectContaining({ value: 'auth', label: 'User accounts' }),
        expect.objectContaining({
          value: 'docker',
          label: 'Docker Compose',
          hint: 'local MongoDB, optional server',
        }),
      ]),
    });
    expect(config).toMatchObject({
      project: 'api',
      language: 'js',
      db: 'mongo',
      pm: 'bun',
      auth: false,
      docker: false,
      agents: true,
    });
  });

  it('honors fully specified flags without further questions', async () => {
    const config = await configure(parseOptions(['api', '--ts', '--pg', '--pm=npm'], {}));
    expect(config).toMatchObject({ auth: false, docker: false });
    expect(p.select).not.toHaveBeenCalled();
    expect(p.multiselect).not.toHaveBeenCalled();
    expect(p.text).not.toHaveBeenCalled();
  });

  it.each([
    [[], false, false],
    [['auth'], true, false],
    [['docker'], false, 'database'],
    [['docker'], false, 'server'],
    [['auth', 'docker'], true, 'database'],
    [['auth', 'docker'], true, 'server'],
  ])('treats account and Docker extras independently for %j', async (chosen, auth, docker) => {
    p.select.mockResolvedValueOnce('pg');
    if (docker) p.select.mockResolvedValueOnce(docker);
    p.multiselect.mockResolvedValueOnce(chosen);
    const config = await configure(parseOptions(['api', '--ts', '--pm=npm'], {}));
    expect(config).toMatchObject({ db: 'pg', auth, docker });
    expect(config.skipInstall).toBe(docker === 'server');
    expect(p.select).toHaveBeenCalledTimes(docker ? 2 : 1);
    if (docker) {
      expect(p.select.mock.calls[1][0]).toMatchObject({
        message: 'What should run in Docker?',
        initialValue: 'database',
        options: [
          { value: 'database', label: 'Database only' },
          { value: 'server', label: 'Database and Express server' },
        ],
      });
    }
    expect(p.multiselect).toHaveBeenCalledTimes(1);
    const { initialValues, options, required } = p.multiselect.mock.calls[0][0];
    expect(initialValues).toEqual([]);
    expect(required).toBe(false);
    expect(options.map(({ value }) => value)).toContain('auth');
    expect(options.map(({ value }) => value)).toContain('docker');
  });

  it('respects --no-auth without hiding Docker', async () => {
    p.select.mockResolvedValueOnce('pg').mockResolvedValueOnce('database');
    p.multiselect.mockResolvedValueOnce(['docker']);
    const config = await configure(parseOptions(['api', '--ts', '--no-auth', '--pm=npm'], {}));
    expect(config).toMatchObject({ db: 'pg', auth: false, docker: 'database' });
    expect(p.select.mock.calls[0][0].options[0].tip).not.toContain('user accounts');
    expect(p.multiselect).toHaveBeenCalledTimes(1);
    const { initialValues, options } = p.multiselect.mock.calls[0][0];
    expect(initialValues).toEqual([]);
    expect(options[0]).toMatchObject({
      value: 'docker',
      hint: 'local PostgreSQL, optional server',
    });
  });

  it('uses the selected database and package manager in Docker tips', async () => {
    p.select.mockResolvedValueOnce('mongo').mockResolvedValueOnce('database');
    p.multiselect.mockResolvedValueOnce(['docker']);
    await configure(parseOptions(['api', '--ts', '--pm=bun'], {}), '24.6.1');
    const [local, both] = p.select.mock.calls[1][0].options;
    expect(local.tip).toContain('MongoDB');
    expect(local.tip).toContain('bun run dev');
    expect(both.tip).toContain('docker compose up --build -d --wait');
  });

  it('keeps --auth enabled and offers only databases that support accounts', async () => {
    p.select.mockResolvedValueOnce('pg');
    p.multiselect.mockResolvedValueOnce([]);
    const config = await configure(parseOptions(['api', '--ts', '--auth', '--pm=npm'], {}));
    expect(config).toMatchObject({ db: 'pg', auth: true, docker: false });
    expect(p.select.mock.calls[0][0].options.map(({ value }) => value)).toEqual(['pg', 'mongo']);
    const extras = p.multiselect.mock.calls[0][0].options.map(({ value }) => value);
    expect(extras).not.toContain('auth');
    expect(extras).toContain('docker');
  });

  it.each([
    ['--docker', 'database'],
    ['--docker-server', 'server'],
  ])('keeps %s and only offers compatible database choices', async (flag, docker) => {
    p.select.mockResolvedValueOnce('mongo');
    p.multiselect.mockResolvedValueOnce(['auth']);
    const config = await configure(parseOptions(['api', '--ts', flag, '--pm=npm'], {}));
    expect(config).toMatchObject({ db: 'mongo', auth: true, docker });
    expect(p.select).toHaveBeenCalledTimes(1);
    expect(p.select.mock.calls[0][0].options.map(({ value }) => value)).toEqual(['pg', 'mongo']);
    expect(p.multiselect.mock.calls[0][0].options.map(({ value }) => value)).not.toContain(
      'docker',
    );
  });

  it('asks about Docker before a requested Node target', async () => {
    p.multiselect.mockResolvedValueOnce(['node', 'docker']);
    p.select
      .mockResolvedValueOnce('pg')
      .mockResolvedValueOnce('server')
      .mockResolvedValueOnce('26');
    const config = await configure(parseOptions(['api', '--ts', '--pm=npm'], {}), '24.6.1');
    expect(p.select.mock.calls.map(([question]) => question.message)).toEqual([
      'Database',
      'What should run in Docker?',
      'Node.js version',
    ]);
    expect(config).toMatchObject({ docker: 'server', node: { version: '26' }, skipInstall: true });
  });

  it('stops before creating files when the Docker prompt is canceled', async () => {
    p.select.mockResolvedValueOnce('mongo').mockResolvedValueOnce(Symbol('cancel'));
    p.multiselect.mockResolvedValueOnce(['docker', 'node']);
    await expect(configure(parseOptions(['api', '--ts', '--pm=npm'], {}))).rejects.toThrow(
      Cancelled,
    );
    expect(p.select).toHaveBeenCalledTimes(2);
  });

  it('offers neither accounts nor Docker for the HTTP-only starter', async () => {
    p.text.mockResolvedValueOnce('backend');
    p.select
      .mockResolvedValueOnce('ts')
      .mockResolvedValueOnce('no-db')
      .mockResolvedValueOnce('npm');
    p.multiselect.mockResolvedValueOnce([]);
    const config = await configure(parseOptions([], {}));
    expect(config).toMatchObject({ auth: false, docker: false });
    expect(p.multiselect.mock.calls[0][0].options.map(({ value }) => value)).toEqual([
      'agents',
      'node',
    ]);
  });

  it('offers another Node version through extras without adding a required step', async () => {
    p.select.mockResolvedValueOnce('no-db').mockResolvedValueOnce('22');
    p.multiselect.mockResolvedValueOnce(['node']);
    const config = await configure(parseOptions(['api', '--ts', '--pm=npm'], {}), '24.5.0');
    const extra = p.multiselect.mock.calls[0][0].options.find(({ value }) => value === 'node');
    expect(extra.hint).toContain('24.5.0');
    expect(p.select.mock.calls[1][0].options.map(({ value }) => value)).toEqual([
      '24.5.0',
      '26',
      '24',
      '22',
    ]);
    expect(config.node.engine).toBe('^22.18.0');
    expect(config.skipInstall).toBe(true);
  });

  it('keeps auto-install on the selected major and hides an explicit target from extras', async () => {
    p.select.mockResolvedValueOnce('pg');
    p.multiselect.mockResolvedValueOnce(['auth']);
    const options = parseOptions(['api', '--ts', '--node', '24', '--pm=npm'], {});
    const config = await configure(options, '24.4.0');
    expect(p.multiselect.mock.calls[0][0].options.map(({ value }) => value)).not.toContain('node');
    expect(config.skipInstall).toBe(false);
    expect(config.node.version).toBe('24');
  });

  it('asks for a supported version when the local runtime is too old', async () => {
    p.select.mockResolvedValueOnce('no-db').mockResolvedValueOnce('22');
    p.multiselect.mockResolvedValueOnce([]);
    const config = await configure(parseOptions(['api', '--ts', '--pm=npm'], {}), '22.17.0');
    expect(config.node.version).toBe('22');
    expect(config.switchNode).toBe(true);
    expect(config.skipInstall).toBe(true);
    await expect(configure(parseOptions(['-y'], {}), '22.17.0')).rejects.toThrow('--node');
  });

  it('allows Bun to install even when a different Node release is selected for tooling', async () => {
    const options = parseOptions(['api', '-y', '--node', '26', '--pm=bun'], {});
    const config = await configure(options, '24.4.0');
    expect(config.switchNode).toBe(true);
    expect(config.skipInstall).toBe(false);
  });

  it('cancels the whole wizard when interrupted', async () => {
    p.select.mockResolvedValueOnce(Symbol('cancel'));
    await expect(configure(parseOptions(['api'], {}))).rejects.toThrow(Cancelled);
    expect(p.multiselect).not.toHaveBeenCalled();
  });
});

describe('directory conflicts', () => {
  let target;
  beforeEach(async () => {
    vi.clearAllMocks();
    target = await fs.mkdtemp(path.join(tmpdir(), 'bubbles-conflict-'));
    await fs.mkdir(path.join(target, 'src', 'nested'), { recursive: true });
    await fs.writeFile(path.join(target, 'src/nested/old.txt'), 'existing work');
    await fs.mkdir(path.join(target, '.git'));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(target, { recursive: true, force: true });
  });

  it('renames without touching the old project', async () => {
    p.select.mockResolvedValueOnce('rename');
    p.text.mockResolvedValueOnce(path.join(target, 'new-api'));
    const destination = await chooseTarget({ project: target });
    expect(destination.target).toBe(path.join(target, 'new-api'));
    expect(await fs.readFile(path.join(target, 'src/nested/old.txt'), 'utf8')).toBe(
      'existing work',
    );
  });

  it('requires the exact token for the current directory and allows cancellation', async () => {
    p.select.mockResolvedValueOnce('overwrite').mockResolvedValueOnce('cancel');
    p.text.mockResolvedValueOnce('delete_current_dir');
    await expect(resolveConflict(process.cwd())).rejects.toThrow('Overwrite confirmation failed');
    await expect(resolveConflict(process.cwd())).rejects.toThrow(Cancelled);
    expect(p.text).toHaveBeenCalledTimes(1);
  });

  it('replaces nested files only after confirmation and preserves Git metadata', async () => {
    vi.spyOn(process, 'cwd').mockReturnValue(target);
    p.select.mockResolvedValueOnce('overwrite');
    p.text.mockResolvedValueOnce('DELETE_CURRENT_DIR');
    const destination = await chooseTarget({ project: target });
    expect(p.text).toHaveBeenCalledOnce();
    await writeProject(destination, new Map([['src/app.js', 'new app']]));
    expect(await fs.readdir(target)).toEqual(['.git', 'src']);
    expect(await fs.readdir(path.join(target, 'src'))).toEqual(['app.js']);
  });

  it('leaves old files in place if an incoming file cannot be staged', async () => {
    p.select.mockResolvedValueOnce('overwrite');
    const destination = await chooseTarget({ project: target });
    const files = new Map([
      ['src', 'file'],
      ['src/app.js', 'conflicting file'],
    ]);
    await expect(writeProject(destination, files)).rejects.toThrow();
    expect(await fs.readFile(path.join(target, 'src/nested/old.txt'), 'utf8')).toBe(
      'existing work',
    );
    expect(await fs.readdir(target)).toEqual(['.git', 'src']);
  });

  it('rolls back a failed replacement after moving the original files', async () => {
    p.select.mockResolvedValueOnce('overwrite');
    const destination = await chooseTarget({ project: target });
    const rename = fs.rename;
    vi.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      if (to === path.join(target, 'src') && path.basename(path.dirname(from)) === 'next') {
        throw new Error('Move failed');
      }
      return rename(from, to);
    });
    const files = new Map([
      ['README.md', 'new'],
      ['src/app.js', 'new'],
    ]);
    await expect(writeProject(destination, files)).rejects.toThrow('Move failed');
    expect(await fs.readFile(path.join(target, 'src/nested/old.txt'), 'utf8')).toBe(
      'existing work',
    );
    expect(await fs.readdir(target)).toEqual(['.git', 'src']);
  });

  it('stops if new files appeared after confirmation', async () => {
    p.select.mockResolvedValueOnce('overwrite');
    const destination = await chooseTarget({ project: target });
    await fs.writeFile(path.join(target, 'README.md'), 'new work');
    await expect(writeProject(destination, new Map([['README.md', 'generated']]))).rejects.toThrow(
      'directory changed',
    );
    expect(await fs.readFile(path.join(target, 'README.md'), 'utf8')).toBe('new work');
    expect(await fs.readdir(target)).toEqual(['.git', 'README.md', 'src']);
  });
});
