import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import * as p from '@clack/prompts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseGitHub } from '../cli/custom/github.js';
import { runCustom } from '../cli/custom/index.js';
import { resolveSource } from '../cli/custom/registry.js';
import { catalogFile, limits, manifestFile } from '../cli/custom/validation.js';
import { Cancelled } from '../cli/ui.js';

vi.mock('node:process', () => ({ stdin: { isTTY: true }, stdout: { isTTY: true } }));
vi.mock('@clack/prompts', () => ({
  unicode: true,
  select: vi.fn(),
  confirm: vi.fn(),
  text: vi.fn(),
  log: { warn: vi.fn() },
  isCancel: (value) => typeof value === 'symbol',
}));

const fixture = path.resolve(import.meta.dirname, '../docs/examples/starters');
const origin = 'https://api.github.com/repos/team/starters';
const template = 'github:team/starters';
const revision = '1234'.repeat(10);
const pinned = template + '#' + revision;
const token = 'sample-private-credential';
let home, project, fetcher, log, warn, remote;

function messages() {
  return [log, warn].flatMap((fn) => fn.mock.calls.flat()).join('\n');
}

/** Represent the same documented example as a Git data API, including unrelated objects. */
function repository() {
  const routes = new Map();
  let next = 0;
  function tree(name, entries) {
    const id = (++next).toString(16).padStart(40, '0');
    routes.set('/git/trees/' + id, { sha: id, tree: entries, truncated: false });
    return { type: 'tree', mode: '040000', path: name, sha: id };
  }
  function file(name, bytes) {
    const sha = createHash('sha1')
      .update('blob ' + bytes.length + '\0')
      .update(bytes)
      .digest('hex');
    const blob = {
      sha,
      size: bytes.length,
      encoding: 'base64',
      content: bytes.toString('base64').replace(/(.{60})/g, '$1\n'),
    };
    routes.set('/git/blobs/' + sha, blob);
    return { type: 'blob', mode: '100644', path: name, sha, size: bytes.length };
  }
  const bytes = (filename) => fs.readFileSync(path.join(fixture, filename));
  const pkg = file('package.json', bytes('notes/files/package.json'));
  const server = file('server.js', bytes('notes/files/src/server.js'));
  server.mode = '100755';
  const gitignore = file('.gitignore', bytes('notes/files/.gitignore'));
  const payload = [pkg, tree('src', [server]), gitignore];
  const manifest = file(manifestFile, bytes('notes/' + manifestFile));
  const notes = tree('notes', [manifest, tree('files', payload)]);
  const unused = tree('other', []);
  const index = file(catalogFile, bytes(catalogFile));
  const root = tree('', [index, notes, unused]);
  const commit = { sha: revision, commit: { tree: { sha: root.sha } } };
  const get = async (url) => {
    const resource = url.slice(origin.length);
    if (resource.startsWith('/commits?')) return Response.json([commit]);
    if (routes.has(resource)) return Response.json(routes.get(resource));
    return new Response('private response body', { status: 404 });
  };
  return { get, routes, commit, root, index, manifest, notes, pkg, payload, unused, file };
}

beforeEach(() => {
  vi.clearAllMocks();
  home = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), 'bubbles-remote-')));
  project = path.join(home, 'Test Project');
  vi.stubEnv('HOME', home);
  vi.stubEnv('USERPROFILE', home);
  vi.stubEnv('BUBBLES_GITHUB_TOKEN', undefined);
  vi.stubEnv('GITHUB_TOKEN', token);
  vi.stubEnv('GH_TOKEN', token);
  remote = repository();
  fetcher = vi.fn(remote.get);
  vi.stubGlobal('fetch', fetcher);
  log = vi.spyOn(console, 'log').mockImplementation(() => {});
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fs.rmSync(home, { force: true, recursive: true, maxRetries: 3 });
});

describe('explicit source selection', () => {
  it('supports GitHub links, branch names with slashes and exact pins', () => {
    expect(parseGitHub('https://github.com/team/starters/')).toEqual(parseGitHub(template));
    expect(parseGitHub('https://github.com/team/starters/tree/v1.0/notes')).toEqual(
      parseGitHub(template + '/notes#v1.0'),
    );
    expect(parseGitHub(template + '/web/notes#feature/demo')).toMatchObject({
      folder: 'web/notes',
      ref: 'feature/demo',
      pinned: false,
    });
    expect(parseGitHub(pinned).pinned).toBe(true);
  });

  it('rejects unknown hosts, secrets in links, traversal and unknown aliases locally', async () => {
    for (const input of [
      'https://other.invalid/team/starters',
      'https://github.com.evil.invalid/team/starters',
      'https://user:secret@github.com/team/starters',
      'https://github.com/team/starters?token=redacted',
      'http://github.com/team/starters',
      'file:///tmp',
      'git@github.com:team/starters',
      'github:team',
      'github:/starters',
      'github:team//folder',
      'github:team/../folder',
      template + '/..',
      template + '/%2E%2E',
      template + '/.git',
      template + '#',
      template + '#x#y',
      template + '#../branch',
      template + '#ref\x1b',
      '@unknown/item',
    ]) {
      await expect(runCustom({ template: input, check: true })).rejects.toThrow();
    }
    expect(fetcher).not.toHaveBeenCalled();
    expect(messages()).not.toContain('secret');
    expect(messages()).not.toContain('redacted');
  });

  it('requires both explicit consent and a commit for unattended copies, with no network fallback', async () => {
    for (const options of [
      { template },
      { template, yes: true },
      { template: pinned },
      { template: template + '#v1', yes: true },
    ]) {
      await expect(resolveSource(options, false)).rejects.toThrow('40-character commit');
    }
    await expect(resolveSource({ template, yes: true }, true)).rejects.toThrow(
      '40-character commit',
    );
    await expect(resolveSource({ template, item: '../other', check: true }, false)).rejects.toThrow(
      '--item',
    );
    await runCustom({ template: fixture, check: true });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('resolves one revision for an entire direct folder and ignores unrelated authentication variables', async () => {
    await runCustom({ template: template + '/notes#feature/demo', check: true });
    const urls = fetcher.mock.calls.map(([url]) => url);
    expect(urls.filter((url) => url.includes('/commits?'))).toEqual([
      origin + '/commits?per_page=1&sha=feature%2Fdemo',
    ]);
    expect(urls.join(' ')).not.toContain(remote.unused.sha);
    expect(urls.join(' ')).not.toContain(remote.index.sha);
    for (const [url, options] of fetcher.mock.calls) {
      expect(url.startsWith(origin + '/')).toBe(true);
      expect(options.redirect).toBe('manual');
      expect(options.headers.Authorization).toBeUndefined();
      expect(options.signal).toBeInstanceOf(AbortSignal);
    }
    expect(messages()).toContain('--template ' + template + '/notes#' + revision);
    expect(messages()).toContain(
      'https://github.com/team/starters/tree/' + revision + '/notes/files',
    );
    expect(messages()).toContain('  files/.gitignore\n  files/package.json\n  files/src/server.js');
    expect(messages()).toContain('No project written');
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it('downloads only an index until an item is selected', async () => {
    await runCustom({ template, check: true });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(messages()).toContain('index only');
    expect(messages()).toContain(revision);
    await expect(runCustom({ template: pinned, yes: true, project })).rejects.toThrow('--item');
    expect(fetcher).toHaveBeenCalledTimes(6);
    expect(fs.existsSync(project)).toBe(false);
  });

  it('copies the same bytes from GitHub and disk, fetching a duplicate blob just once', async () => {
    const direct = path.join(home, 'local/notes');
    fs.cpSync(path.join(fixture, 'notes'), direct, { recursive: true });
    const asset = Buffer.from([255, 0, 254, 1, 128, 3]);
    for (const name of ['a.bin', 'b.bin']) {
      fs.writeFileSync(path.join(direct, 'files', name), asset);
      remote.payload.push(remote.file(name, asset));
    }
    const localProject = path.join(home, 'copy', 'Test Project');
    await runCustom({ template: direct, project: localProject, yes: true });
    expect(fetcher).not.toHaveBeenCalled();
    await runCustom({ template: pinned, item: 'notes', project, yes: true });
    const files = fs.readdirSync(project, { recursive: true }).sort();
    expect(files).toEqual(fs.readdirSync(localProject, { recursive: true }).sort());
    for (const file of files) {
      const target = path.join(project, file);
      if (fs.statSync(target).isDirectory()) continue;
      expect(fs.readFileSync(target)).toEqual(fs.readFileSync(path.join(localProject, file)));
      if (process.platform !== 'win32') expect(fs.statSync(target).mode & 0o111).toBe(0);
    }
    expect(messages()).toContain('--template ' + pinned + ' --item notes');
    expect(messages()).toContain(
      'https://github.com/team/starters/tree/' + revision + '/notes/files',
    );
    const id = remote.payload.at(-1).sha;
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith(id))).toHaveLength(1);
    expect(p.confirm).not.toHaveBeenCalled();
  });
});

describe('consent and local configuration', () => {
  it('previews the selected commit and defaults to declining a remote copy', async () => {
    p.select.mockResolvedValueOnce('notes');
    p.text.mockResolvedValueOnce(project);
    p.confirm.mockImplementationOnce(async (question) => {
      expect(question.initialValue).toBe(false);
      expect(messages()).toContain(pinned);
      expect(messages()).toContain('own risk');
      expect(messages()).toContain(project);
      expect(fs.existsSync(project)).toBe(false);
      return false;
    });
    await expect(runCustom({ template })).rejects.toBeInstanceOf(Cancelled);
    expect(p.select.mock.calls[0][0].options[0].value).toBe('notes');
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it('cancels without reading any item and writes only the selected snapshot on confirmation', async () => {
    p.select.mockResolvedValueOnce(Symbol('cancel'));
    await expect(runCustom({ template, project })).rejects.toBeInstanceOf(Cancelled);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fs.readdirSync(home)).toEqual([]);
    p.confirm.mockImplementationOnce(async () => {
      remote.routes.clear();
      fetcher.mockClear();
      return true;
    });
    await runCustom({ template, project, item: 'notes' });
    expect(fetcher).not.toHaveBeenCalled();
    expect(fs.readFileSync(path.join(project, 'src/server.js'), 'utf8')).toContain('app.get');
  });

  it('pins aliases locally, uses only the dedicated token and never follows a redirect', async () => {
    vi.stubEnv('BUBBLES_GITHUB_TOKEN', token);
    await runCustom({ registry: 'add', alias: '@team', source: template + '#v1' });
    expect(fetcher).toHaveBeenCalledTimes(3);
    for (const [url, options] of fetcher.mock.calls) {
      expect(new URL(url).origin).toBe('https://api.github.com');
      expect(url).not.toContain(token);
      expect(options.headers.Authorization).toBe('Bearer ' + token);
    }
    const filename = path.join(home, '.config/bubbles-express-generator/registries/team.json');
    expect(JSON.parse(fs.readFileSync(filename))).toEqual({ source: pinned });
    if (process.platform !== 'win32') expect(fs.statSync(filename).mode & 0o077).toBe(0);
    fetcher.mockClear();
    await runCustom({ registry: 'list' });
    expect(fetcher).not.toHaveBeenCalled();
    await runCustom({ template: '@team/notes', project, yes: true });
    expect(fetcher.mock.calls[0][0]).toContain('&sha=' + revision);
    fetcher.mockClear();
    fetcher.mockResolvedValueOnce(
      new Response(token, { status: 302, headers: { Location: 'https://example.invalid' } }),
    );
    await expect(runCustom({ template: '@team', check: true })).rejects.toThrow('redirect refused');
    expect(fetcher).toHaveBeenCalledOnce();
    await runCustom({ registry: 'remove', alias: '@team' });
    expect(messages()).not.toContain(token);
  });

  it('rejects a tampered alias pointing to a moving ref before any network request', async () => {
    const folder = path.join(home, '.config/bubbles-express-generator/registries');
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(
      path.join(folder, 'team.json'),
      JSON.stringify({ source: template + '#main' }),
    );
    await expect(runCustom({ template: '@team/notes', check: true })).rejects.toThrow(
      'Invalid settings',
    );
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rechecks the local source boundary after renaming an existing destination', async () => {
    const local = path.join(home, 'templates');
    fs.cpSync(fixture, local, { recursive: true });
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, 'keep'), 'original');
    p.select.mockResolvedValueOnce('rename');
    p.text.mockResolvedValueOnce(path.join(local, 'new'));
    await expect(runCustom({ template: local, item: 'notes', project })).rejects.toThrow('overlap');
    expect(fs.readFileSync(path.join(project, 'keep'), 'utf8')).toBe('original');
    expect(fs.existsSync(path.join(local, 'new'))).toBe(false);
  });
});

describe('incomplete or unsafe GitHub responses', () => {
  it.each([
    [401, /BUBBLES_GITHUB_TOKEN/],
    [403, /read access/],
    [404, /unavailable/],
    [422, /ref/],
    [429, /rate limit/],
    [500, /HTTP 500/],
  ])(
    'handles HTTP %i without echoing response bodies or touching the destination',
    async (status, message) => {
      fetcher.mockResolvedValueOnce(new Response(token, { status }));
      await expect(
        runCustom({ template: pinned, item: 'notes', project, yes: true }),
      ).rejects.toThrow(message);
      expect(messages()).not.toContain(token);
      expect(fs.readdirSync(home)).toEqual([]);
    },
  );

  it('gives rate-limit reset guidance and redacts transport errors', async () => {
    fetcher.mockResolvedValueOnce(
      new Response('', {
        status: 403,
        headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '4102444800' },
      }),
    );
    await expect(runCustom({ template, check: true })).rejects.toThrow('2100-01-01');
    fetcher.mockRejectedValueOnce(new Error(token));
    await expect(runCustom({ template, check: true })).rejects.toThrow(
      'Cannot read GitHub response',
    );
    vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(AbortSignal.abort());
    fetcher.mockRejectedValueOnce(new Error(token));
    await expect(runCustom({ template, check: true })).rejects.toThrow('timed out');
    expect(messages()).not.toContain(token);
  });

  it('rejects invalid JSON, a moved pin, duplicate names and incomplete trees', async () => {
    fetcher.mockResolvedValueOnce(new Response('invalid'));
    await expect(runCustom({ template, check: true })).rejects.toThrow('Invalid GitHub response');
    remote.commit.sha = '0'.repeat(40);
    await expect(runCustom({ template: pinned, check: true })).rejects.toThrow('requested commit');
    const root = remote.routes.get('/git/trees/' + remote.root.sha);
    root.tree.push(remote.index);
    await expect(runCustom({ template, check: true })).rejects.toThrow('duplicate');
    root.truncated = true;
    await expect(runCustom({ template, check: true })).rejects.toThrow('Incomplete GitHub tree');
  });

  it('rejects unsupported Git entries, conflicting names and attempts to leave the payload', async () => {
    for (const [path, mode, type, problem] of [
      ['link', '120000', 'blob', /regular file/],
      ['module', '160000', 'commit', /regular file/],
      ['../other', '100644', 'blob', /path/],
      ['.npmrc', '100644', 'blob', /Blocked/],
      ['PACKAGE.JSON', '100644', 'blob', /Conflicting/],
      ['.env', '100644', 'blob', /env.example/],
    ]) {
      remote.payload.push({ ...remote.pkg, path, mode, type });
      await expect(runCustom({ template, item: 'notes', check: true })).rejects.toThrow(problem);
      remote.payload.pop();
    }
    remote.notes.mode = '120000';
    await expect(runCustom({ template, item: 'notes', check: true })).rejects.toThrow('directory');
    expect(fs.readdirSync(home)).toEqual([]);
  });

  it('rejects oversized metadata before requesting it and bounds streamed response bytes', async () => {
    const blob = '/git/blobs/' + remote.manifest.sha;
    remote.manifest.size = limits.metadata + 1;
    await expect(runCustom({ template, item: 'notes', check: true })).rejects.toThrow('65536');
    expect(fetcher.mock.calls.some(([url]) => url.endsWith(blob))).toBe(false);
    remote.manifest.size = 1;
    remote.routes.set(blob, { content: 'x'.repeat(8192) });
    await expect(runCustom({ template, item: 'notes', check: true })).rejects.toThrow(
      'response too large',
    );
  });

  it('verifies size and Git blob identity before copying to an existing directory', async () => {
    fs.mkdirSync(project);
    fs.writeFileSync(path.join(project, 'keep'), 'original');
    const blob = '/git/blobs/' + remote.pkg.sha;
    const data = remote.routes.get(blob);
    const copy = () => runCustom({ template: pinned, item: 'notes', project, yes: true });
    data.content = Buffer.alloc(data.size).toString('base64');
    await expect(copy()).rejects.toThrow('inconsistent GitHub blob');
    data.size = 0;
    await expect(copy()).rejects.toThrow('Invalid GitHub blob');
    remote.routes.delete(blob);
    await expect(copy()).rejects.toThrow('unavailable');
    expect(fs.readdirSync(project)).toEqual(['keep']);
    expect(fs.readFileSync(path.join(project, 'keep'), 'utf8')).toBe('original');
  });
});
