import { createHash } from 'node:crypto';

import { checkFolder, limits } from './validation.js';

const sha = /^[a-f0-9]{40}$/i;
const segment = /^[a-z0-9_-][a-z0-9_.-]*$/i;
const invalid =
  'Use github:owner/repository[/folder][#ref] or a GitHub repository or /tree/ref/folder URL without credentials or query strings.';

/** Parse user input locally. No user-provided origin, URL or path is passed to fetch. */
export function parseGitHub(input) {
  let repo, folder, ref;
  if (input.startsWith('github:')) {
    const parts = input.slice(7).split('#');
    if (parts.length > 2 || parts[1] === '') throw new Error(invalid);
    ref = parts[1];
    const [owner, name, ...path] = parts[0].split('/');
    repo = [owner, name];
    if (path.length) folder = checkFolder(path.join('/'));
  } else {
    const match = input.match(
      /^https:\/\/github\.com\/([^/]+)\/([^/]+)(?:\/tree\/([^/]+)(?:\/(.+?))?)?\/?$/,
    );
    if (!match) throw new Error(invalid);
    repo = match.slice(1, 3);
    ref = match[3];
    if (match[4]) folder = checkFolder(match[4]);
  }
  if (
    !repo[0] ||
    !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(repo[0]) ||
    !repo[1] ||
    !segment.test(repo[1]) ||
    repo[1].length > 100 ||
    (ref &&
      (ref.length > 255 || ref.includes('..') || ref.split('/').some((s) => !segment.test(s))))
  ) {
    throw new Error(invalid);
  }
  return { repo: repo.join('/'), folder, ref, pinned: Boolean(ref && sha.test(ref)) };
}

function statusError(response) {
  const { status, headers } = response;
  if (status >= 300 && status < 400) {
    return new Error('GitHub redirect refused. Use the current owner and repository name.');
  }
  if (
    status === 429 ||
    (status === 403 && (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after')))
  ) {
    const reset = new Date(Number(headers.get('x-ratelimit-reset')) * 1000);
    const retry = reset.valueOf() > Date.now() ? ' after ' + reset.toISOString() : ' later';
    return new Error('GitHub rate limit reached. Retry' + retry + ' or use a local checkout.');
  }
  if ([401, 403, 404, 409, 422].includes(status)) {
    return new Error(
      'GitHub source unavailable. Check the repository and ref. For private access, set BUBBLES_GITHUB_TOKEN with read access to Contents.',
    );
  }
  return new Error('GitHub returned HTTP ' + status + '. Try again later or use a local checkout.');
}

/** Bound both decoded response traffic and the number and duration of sequential API reads. */
function client(repo) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'bubbles-express-generator',
  };
  const token = process.env.BUBBLES_GITHUB_TOKEN?.trim();
  if (token) headers.Authorization = 'Bearer ' + token;
  const deadline = Date.now() + 120000;
  let remaining = 64 * 1024 * 1024;
  let requests = 0;
  return async (route, limit = 8 * 1024 * 1024) => {
    if (++requests > 1100 || Date.now() >= deadline) {
      throw new Error(
        'GitHub request budget exceeded. Try a smaller template or a local checkout.',
      );
    }
    const signal = AbortSignal.timeout(Math.max(1, Math.min(15000, deadline - Date.now())));
    const error = () =>
      new Error(
        signal.aborted
          ? 'GitHub request timed out. Try again or use a local checkout.'
          : 'Cannot read GitHub response. Check your connection and try again.',
      );
    const response = await fetch('https://api.github.com/repos/' + repo + route, {
      headers,
      signal,
      redirect: 'manual',
    }).catch(() => {
      throw error();
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw statusError(response);
    }
    const chunks = [];
    let size = 0;
    try {
      for await (const chunk of response.body) {
        size += chunk.length;
        remaining -= chunk.length;
        if (size > limit || remaining < 0) break;
        chunks.push(chunk);
      }
    } catch {
      throw error();
    }
    if (size > limit || remaining < 0)
      throw new Error('GitHub response too large. Use a smaller repository or a local checkout.');
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw new Error('Invalid GitHub response. Retry or use a local checkout.');
    }
  };
}

function validId(id) {
  return typeof id === 'string' && sha.test(id);
}

function decodeBlob(data, entry, relative) {
  if (
    data?.sha !== entry.sha ||
    data.encoding !== 'base64' ||
    data.size !== entry.size ||
    typeof data.content !== 'string' ||
    /[^a-z0-9+/=\r\n]/i.test(data.content)
  ) {
    throw new Error('Invalid GitHub blob for ' + relative + '. Retry with the full commit ID.');
  }
  const bytes = Buffer.from(data.content, 'base64');
  const digest = createHash('sha1')
    .update('blob ' + bytes.length + '\0')
    .update(bytes)
    .digest('hex');
  if (bytes.length !== entry.size || digest !== entry.sha) {
    throw new Error(
      'Incomplete or inconsistent GitHub blob for ' + relative + '. Retry the download.',
    );
  }
  return bytes;
}

/** Resolve one revision. Further reads use only immutable tree and blob IDs for that repository. */
export async function openGitHub({ repo, folder, ref, pinned }) {
  const request = client(repo);
  const commits = await request(
    '/commits?per_page=1' + (ref ? '&sha=' + encodeURIComponent(ref) : ''),
  );
  const revision = commits?.[0]?.sha;
  const treeId = commits?.[0]?.commit?.tree?.sha;
  if (!validId(revision) || !validId(treeId) || (pinned && revision !== ref.toLowerCase())) {
    throw new Error('GitHub did not return the requested commit. Check the repository and ref.');
  }

  const trees = new Map();
  const blobs = new Map();
  async function tree(id) {
    if (trees.has(id)) return trees.get(id);
    const data = await request('/git/trees/' + id);
    if (data?.sha !== id || data.truncated !== false || !Array.isArray(data.tree)) {
      throw new Error('Incomplete GitHub tree. Use a smaller repository or a local checkout.');
    }
    const entries = new Map();
    for (const entry of data.tree) {
      if (typeof entry?.path !== 'string' || !validId(entry.sha) || entries.has(entry.path)) {
        throw new Error('Invalid or duplicate GitHub tree entry. Check the repository.');
      }
      entries.set(entry.path, entry);
    }
    trees.set(id, entries);
    return entries;
  }

  async function findTree(id, relative) {
    for (const part of relative ? relative.split('/') : []) {
      const entry = (await tree(id)).get(part);
      if (entry?.type !== 'tree' || entry.mode !== '040000') {
        throw new Error(
          'Missing GitHub directory or unsupported link at ' +
            relative +
            '/. Check the source path.',
        );
      }
      id = entry.sha;
    }
    return id;
  }
  const root = await findTree(treeId, folder);
  async function directory(relative) {
    return tree(await findTree(root, relative));
  }

  const suffix = folder ? '/' + folder : '';
  return {
    location: 'github:' + repo + suffix + '#' + revision,
    reviewRoot: 'https://github.com/' + repo + '/tree/' + revision + suffix,
    async select(relative) {
      await directory(relative);
    },
    async read(relative, limit) {
      const parts = relative.split('/');
      const name = parts.pop();
      const entry = (await directory(parts.join('/'))).get(name);
      if (!entry) return;
      if (entry.type !== 'blob' || !['100644', '100755'].includes(entry.mode)) {
        throw new Error(
          'Expected a regular file at ' + relative + '. Remove links and submodules.',
        );
      }
      if (!Number.isSafeInteger(entry.size) || entry.size < 0 || entry.size > limit) {
        throw new Error(
          relative + ' has an invalid size or exceeds the limit of ' + limit + ' bytes.',
        );
      }
      if (!blobs.has(entry.sha)) {
        const data = await request(
          '/git/blobs/' + entry.sha,
          Math.min(2 * limits.file, 4096 + Math.ceil(entry.size * 1.5)),
        );
        blobs.set(entry.sha, decodeBlob(data, entry, relative));
      }
      const bytes = blobs.get(entry.sha);
      if (bytes.length !== entry.size)
        throw new Error('Inconsistent GitHub file size at ' + relative + '.');
      return bytes;
    },
    async *entries(relative) {
      for (const entry of (await directory(relative)).values()) {
        yield { name: entry.path, directory: entry.type === 'tree' };
      }
    },
  };
}
