import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { openLocal } from '../cli/custom/local.js';
import { projectFiles, snapshot } from '../cli/custom/snapshot.js';
import {
  catalogFile,
  entryKey,
  limits,
  manifestFile,
  parseCatalog,
  parseManifest,
} from '../cli/custom/validation.js';
import { parseOptions } from '../cli/options.js';
import { writeProject } from '../cli/project.js';

const cli = path.resolve(import.meta.dirname, '../cli/index.js');
const examples = path.resolve(import.meta.dirname, '../docs/examples/starters');
const json = (value) => Buffer.from(JSON.stringify(value));
let cwd, home, source, files;

beforeEach(() => {
  cwd = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), 'bubbles-custom-')));
  home = path.join(cwd, 'home');
  source = path.join(cwd, 'templates/notes');
  files = path.join(source, 'files');
  fs.mkdirSync(home);
  fs.cpSync(examples, path.dirname(source), { recursive: true });
});

afterEach(() => {
  fs.rmSync(cwd, { force: true, recursive: true, maxRetries: 3 });
});

function run(...args) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 10000,
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      BUBBLES_PM: 'invalid',
      BUBBLES_SKIP_INSTALL: '0',
      BUBBLES_GITHUB_TOKEN: '',
      PATH: path.join(cwd, 'bin') + path.delimiter + process.env.PATH,
    },
  });
}

function put(file, contents) {
  const full = path.join(files, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, contents);
}

describe('custom project boundary', () => {
  it('only replaces the opted-in root name and copies the original snapshot, including binary assets', async () => {
    const binary = Buffer.from([255, 0, 1, 2]);
    put('src/image 1.bin', binary);
    put('src/text.ts.tpl', '{{name}} {{projectName}}\r\n');
    put('app/package.json', '{"name":"{{name}}","scripts":{"dev":"anything"}}');
    put('package-lock.json', '{ "name": "{{name}}" }\n');
    put('.env.example', 'KEY=\n');
    fs.mkdirSync(path.join(files, 'empty'));
    fs.writeFileSync(path.join(source, '.env'), 'IGNORE_ME');
    const template = await snapshot(await openLocal(source));
    put('src/image 1.bin', 'changed');
    const output = projectFiles(template, path.join(cwd, 'Über API'));
    expect(output.get('src/image 1.bin')).toEqual(binary);
    expect(output.get('src/text.ts.tpl').toString()).toBe('{{name}} {{projectName}}\r\n');
    expect(output.get('app/package.json').toString()).toContain('"{{name}}"');
    expect(output.get('package-lock.json').toString()).toBe('{ "name": "{{name}}" }\n');
    expect(output.has('.env.example')).toBe(true);
    expect(output.has('.env')).toBe(false);
    expect(output.has('empty')).toBe(false);
    expect(JSON.parse(output.get('package.json')).name).toBe('uber-api');
    expect(template.report.scripts).toBe(2);
  });

  it.each(['{ "name": "@team/notes" }\n', '{}'])(
    'keeps the original root package %s',
    async (value) => {
      put('package.json', value);
      const template = await snapshot(await openLocal(source));
      expect(projectFiles(template, cwd).get('package.json').toString()).toBe(value);
    },
  );

  it('never invokes a renderer, installer, script or hook during check, normal copy or -y', () => {
    const marker = "node -e \"require('node:fs').writeFileSync('RAN','unexpected')\"";
    put(
      'package.json',
      json({
        name: '{{name}}',
        scripts: { preinstall: marker, install: marker, postinstall: marker, prepare: marker },
        dependencies: { dep: 'https://redacted.example/private' },
      }),
    );
    put('index.js', 'throw new Error("never import me");');
    put('binding.gyp', '{}');
    fs.mkdirSync(path.join(cwd, 'bin'));
    for (const command of ['npm', 'bun']) {
      fs.writeFileSync(path.join(cwd, 'bin', command), '#!/bin/sh\ntouch RAN\nexit 1\n', {
        mode: 0o755,
      });
      fs.writeFileSync(path.join(cwd, 'bin', command + '.cmd'), '@echo RAN>RAN\r\nexit /b 1\r\n');
    }
    const check = run('--template', source, '--check');
    expect(check.status, check.stderr).toBe(0);
    expect(check.stdout).toContain('4 scripts');
    expect(check.stdout).toContain('  files/package.json');
    expect(check.stdout).toContain('  files/index.js');
    expect(check.stderr).toContain('No official registry');
    expect(check.stderr).toContain('Use at your own risk');
    expect(check.stderr).toContain('binding.gyp, install, postinstall, preinstall, prepare');
    expect(check.stderr + check.stdout).not.toMatch(/redacted|writeFileSync/);
    expect(fs.readdirSync(home)).toEqual([]);
    expect(fs.existsSync(path.join(cwd, 'backend'))).toBe(false);
    for (const args of [['My App'], ['--yes'], ['Third', '--skip-install']]) {
      const result = run(...args, '--template', source);
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain('No dependencies installed or scripts run');
      expect(result.stderr).toContain('postinstall');
      const target = path.join(cwd, args[0] === '--yes' ? 'backend' : args[0]);
      const pkg = JSON.parse(fs.readFileSync(path.join(target, 'package.json')));
      expect(pkg.scripts.prepare).toBe(marker);
      expect(fs.readdirSync(target).sort()).toEqual([
        '.gitignore',
        'binding.gyp',
        'index.js',
        'package.json',
        'src',
      ]);
    }
    expect(
      fs.readdirSync(cwd, { recursive: true }).some((file) => path.basename(file) === 'RAN'),
    ).toBe(false);
  });

  it.each([
    ['--learning'],
    ['--ts'],
    ['--pm', 'bun'],
    ['--node', 'current'],
    ['--docker'],
    ['--auth'],
    ['--agents'],
    ['--pg'],
    ['--preset', 'minimal'],
    ['--template', './duplicate'],
    ['--item', 'one', '--item', 'two'],
    ['out', '--check'],
  ])('rejects conflicting %s before looking up a source', (...args) => {
    expect(() => parseOptions(['--template', 'github:org/repo', ...args])).toThrow();
  });

  it('preserves ordinary usage and rejects incomplete or ambiguous commands', () => {
    expect(parseOptions(['registry'], {}).project).toBe('registry');
    for (const args of [
      ['--check'],
      ['--item', 'one'],
      ['registry', 'list', 'more'],
      ['registry', 'add', '@org'],
      ['registry', 'list', '-y'],
    ]) {
      expect(() => parseOptions(args, {})).toThrow();
    }
    expect(run('--template', source).status).toBe(1);
    expect(run('--help').stdout).toContain('No official registry');
  });
});

describe('local source validation', () => {
  it.each([
    ['package.json', '{} invalid', /Invalid JSON/],
    ['package.json', '["not an object"]', /JSON object/],
    ['package.json', '{"scripts":{"dev":0}}', /scripts/],
    ['package.json', '{"dependencies":[]}', /dependencies/],
    ['package.json', '{"name":"{{name}}-suffix"}', /package.json name/],
    ['package.json', '{"name":""}', /package.json name/],
    ['package.json', '{"name":true}', /package.json name/],
    ['sub/package.json', '{"devDependencies":null}', /devDependencies/],
    ['.env', 'PRIVATE CONTENT', /env.example/],
    ['nested/config/.env.local', 'PRIVATE CONTENT', /files\/nested\/config\/\.env\.local/],
    ['nested/.mcp.json', 'PRIVATE CONTENT', /files\/nested\/\.mcp\.json/],
    ['.env.production', 'PRIVATE CONTENT', /env.example/],
    ['.npmrc', 'PRIVATE CONTENT', /Blocked/],
    ['.agents/skills/SKILL.md', 'content', /Blocked/],
    ['.git/hooks/pre-commit', 'content', /Blocked/],
    ['.vscode/tasks.json', 'content', /Blocked/],
    ['lfs.txt', 'version https://git-lfs.github.com/spec/v1\noid sha256:anything', /LFS/],
  ])('rejects unsafe or invalid %s content before writing', async (filename, value, problem) => {
    put(filename, value);
    await expect(snapshot(await openLocal(source))).rejects.toThrow(problem);
  });

  it('explains missing files and leaves nonempty destinations intact on bad input', async () => {
    const existing = path.join(cwd, 'existing');
    fs.mkdirSync(existing);
    fs.writeFileSync(path.join(existing, 'original'), 'keep');
    const missing = run('--template', existing, '--check');
    expect(missing.stderr).toContain(manifestFile);
    fs.unlinkSync(path.join(files, 'package.json'));
    await expect(snapshot(await openLocal(source))).rejects.toThrow('files/package.json');
    fs.writeFileSync(path.join(source, manifestFile), '{secret-that-must-not-leak');
    const result = run(existing, '-y', '--template', source);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Invalid JSON');
    expect(result.stderr).not.toContain('secret-that-must-not-leak');
    expect(fs.readdirSync(existing)).toEqual(['original']);
    expect(fs.readFileSync(path.join(existing, 'original'), 'utf8')).toBe('keep');
  });

  it('bounds local metadata and payload reads including aggregate size', async () => {
    const local = await openLocal(source);
    fs.truncateSync(path.join(source, manifestFile), limits.metadata + 1);
    await expect(snapshot(local)).rejects.toThrow('65536');
    fs.copyFileSync(path.join(examples, 'notes', manifestFile), path.join(source, manifestFile));
    put('large', '');
    fs.truncateSync(path.join(files, 'large'), limits.file + 1);
    await expect(snapshot(local)).rejects.toThrow(String(limits.file));
    fs.truncateSync(path.join(files, 'large'), limits.file);
    for (let i = 0; i < 3; i++) {
      put('large' + i, '');
      fs.truncateSync(path.join(files, 'large' + i), limits.file);
    }
    await expect(snapshot(local)).rejects.toThrow('exceeds');
  });

  it('limits directory depth before opening a deep payload', async () => {
    put('a/'.repeat(limits.depth) + 'too-deep', '');
    await expect(snapshot(await openLocal(source))).rejects.toThrow('32 levels');
  });

  it('counts directory and file entries even for empty files', async () => {
    const local = await openLocal(source);
    local.entries = async function* () {
      for (let i = 0; i <= limits.entries; i++) yield { name: 'file' + i, directory: false };
    };
    const read = local.read;
    local.read = (name, limit) => (name === manifestFile ? read(name, limit) : Buffer.alloc(0));
    await expect(snapshot(local)).rejects.toThrow('1,000 entries');
  });

  it('blocks unsafe path segments, tool settings and platform-specific names', () => {
    for (const name of [
      '.',
      '..',
      '/x',
      'a/b',
      '\\x',
      'c:stream',
      'foo.',
      'file ',
      'nul.txt',
      'CON .txt',
      'COM1',
      'A\x1Bhidden',
      'a\u202eb',
      '.GIT',
      '.gitconfig',
      'GIT~1',
      '.github',
      '.vscode',
      '.codex',
      '.cursor',
      '.claude',
      '.claude.json',
      '.mcp.json',
      '.gemini',
      'Gemini.md',
      'CLAUDE.md',
      'AGENTS.md',
      '.envrc',
      'node_modules',
      '.devcontainer.json',
      'x.code-workspace',
    ]) {
      expect(() => entryKey(name), JSON.stringify(name)).toThrow();
    }
    expect(entryKey('Résumé')).toBe(entryKey('re\u0301sume\u0301'));
    expect(entryKey('README')).toBe(entryKey('ReadMe'));
  });

  it.skipIf(process.platform === 'win32')(
    'does not follow hard links, directory links or linked sources',
    async () => {
      const local = await openLocal(source);
      const link = path.join(files, 'alias');
      fs.linkSync(path.join(files, 'package.json'), link);
      await expect(snapshot(local)).rejects.toThrow(/links/);
      fs.unlinkSync(link);
      fs.symlinkSync(source, link);
      await expect(snapshot(local)).rejects.toThrow(/links/);
      await expect(openLocal(link)).rejects.toThrow(/directory/);
      fs.unlinkSync(link);
      fs.symlinkSync(source, path.join(cwd, 'redirect'));
      const result = run('redirect/nested/app', '--template', source);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('overlap');
      expect(fs.existsSync(path.join(source, 'nested'))).toBe(false);
    },
  );

  it('protects source, ancestors, descendants, alias settings and existing destination files', () => {
    for (const target of [source, path.dirname(source), path.join(source, 'new/app')]) {
      expect(run(target, '--template', source, '-y').stderr).toContain('overlap');
    }
    const settings = path.join(home, '.config/bubbles-express-generator/registries');
    expect(run(settings, '--template', source, '-y').stderr).toContain('configuration');
    const project = path.join(cwd, 'project');
    fs.mkdirSync(path.join(project, '.git'), { recursive: true });
    fs.writeFileSync(path.join(project, '.git/keep'), 'keep');
    expect(run(project, '--template', source, '-y').status).toBe(0);
    expect(fs.readFileSync(path.join(project, '.git/keep'), 'utf8')).toBe('keep');
    expect(run(project, '--template', source, '-y').stderr).toContain('not empty');
  });

  it('removes partial new targets and preserves existing folders when staging fails', async () => {
    const bad = new Map([
      ['first', 'ok'],
      ['../outside', 'denied'],
    ]);
    for (const target of [path.join(cwd, 'new/project'), home]) {
      await expect(writeProject({ target, entries: [] }, bad, { staged: true })).rejects.toThrow(
        'output path',
      );
    }
    expect(fs.existsSync(path.join(cwd, 'new'))).toBe(false);
    expect(fs.readdirSync(home)).toEqual([]);
    expect(fs.existsSync(path.join(cwd, 'outside'))).toBe(false);
  });
});

describe('registry files and local aliases', () => {
  it('requires a printable versioned manifest without commands or hooks', () => {
    for (const data of [
      {},
      { schemaVersion: '1', name: 'API' },
      { schemaVersion: 1, name: ' ' },
      { schemaVersion: 1, name: 'Title\nFake' },
      { schemaVersion: 1, name: 'API', description: '\x1b[2J' },
      { schemaVersion: 1, name: 'API', hooks: {} },
      { schemaVersion: 1, name: 'API', postinstall: 'anything' },
    ]) {
      expect(() => parseManifest(json(data))).toThrow();
    }
    expect(() => parseManifest(Buffer.from([0xff]))).toThrow('UTF-8');
  });

  it('accepts only unique local children of the registry', () => {
    const item = { name: 'one', path: 'child' };
    for (const templates of [
      [],
      [item, item],
      [item, { name: 'two', path: 'Child' }],
      [{ ...item, url: 'other' }],
      [{ name: '@org', path: 'folder' }],
      ...[
        '.',
        '..',
        '../out',
        '/abs',
        'a//b',
        'c:\\root',
        'https://example.org',
        'github:other/repo',
        'sp ace',
        'a/.git',
      ].map((folder) => [{ ...item, path: folder }]),
    ]) {
      expect(() => parseCatalog(json({ schemaVersion: 1, templates }))).toThrow();
    }
  });

  it('lists only the index, validates the requested child and never follows nested registries', () => {
    const registry = path.dirname(source);
    const index = path.join(registry, catalogFile);
    fs.writeFileSync(
      index,
      json({
        schemaVersion: 1,
        templates: [
          { name: 'notes', path: 'notes' },
          { name: 'nested', path: 'nested' },
        ],
      }),
    );
    fs.mkdirSync(path.join(registry, 'nested'));
    fs.copyFileSync(index, path.join(registry, 'nested', catalogFile));
    const list = run('--template', registry, '--check');
    expect(list.status).toBe(0);
    expect(list.stdout).toContain('index only');
    expect(list.stdout).toContain('nested');
    expect(list.stdout).not.toContain('Inspected');
    expect(run('--template', registry, '--item', 'nested', '--check').stderr).toContain(
      'nested/' + manifestFile,
    );
    expect(run('--template', registry, '--item', 'notes', '--check').stdout).toContain('Inspected');
    expect(run('output', '--template', registry, '-y').stderr).toContain('--item');
    expect(run('--template', registry, '--item', 'other', '--check').stderr).toContain(
      'Unknown registry item',
    );
    fs.copyFileSync(index, path.join(source, catalogFile));
    expect(run('--template', source, '--check').stdout).toContain('Notes API');
  });

  it('saves only a local source and never silently replaces or trusts a registered item', () => {
    const registry = path.dirname(source);
    expect(run('registry', 'list').stdout).toContain('No saved registries');
    expect(run('registry', 'add', '@team', 'templates').status).toBe(0);
    expect(run('registry', 'list').stdout).toContain('@team  ' + registry);
    expect(run('registry', 'add', '@team', 'templates').stderr).toContain('already exists');
    expect(run('registry', 'add', '@other', '@team').status).toBe(1);
    expect(run('registry', 'add', '@../bad', 'templates').status).toBe(1);
    expect(run('--template', '@team/notes', '--item', 'notes', '--check').status).toBe(1);
    expect(run('output', '--template', '@team/notes', '-y').status).toBe(0);
    expect(run('--template', '@team', '--item', 'notes', '--check').stderr).toContain('own risk');
    put('.env', 'LOCAL_SECRET');
    expect(run('--template', '@team/notes', '--check').status).toBe(1);
    expect(run('registry', 'remove', '@team').stdout).toContain('source is unchanged');
    expect(fs.existsSync(path.join(source, manifestFile))).toBe(true);
    expect(run('--template', '@team/notes', '--check').stderr).toContain('Unknown registry');
    expect(run('registry', 'remove', '@team').status).toBe(1);
  });
});
