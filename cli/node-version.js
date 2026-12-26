import { spawnSync } from 'node:child_process';

// Node 22.18 enabled TypeScript stripping by default. Keep the declarations on the same major.
const releases = {
  22: { minimumMinor: 18, types: '22.20.8' },
  24: { minimumMinor: 0, types: '24.19.5' },
  26: { minimumMinor: 0, types: '26.6.12' },
};

export const nodeMajors = Object.keys(releases).reverse();

/** Read the real Node version. Bun reports its own compatibility level in process.versions.node. */
export function detectNode() {
  if (!process.versions.bun) return process.versions.node;
  const result = spawnSync('node', ['--version'], { encoding: 'utf8', timeout: 3000 });
  return result.status === 0 ? result.stdout.trim().replace(/^v/, '') : undefined;
}

/** Resolve a major or exact release offline, returning its toolchain or null for unsupported input. */
export function nodeTarget(input) {
  const version = input?.replace(/^v/, '');
  const match = /^(\d+)(?:\.(0|[1-9]\d*)\.(?:0|[1-9]\d*))?$/.exec(version);
  if (!match) return null;
  const [, major, minor] = match;
  const release = releases[major];
  if (!release || (minor !== undefined && Number(minor) < release.minimumMinor)) return null;
  return {
    major,
    version,
    engine: `^${major}.${release.minimumMinor}.0`,
    types: release.types,
  };
}

/** Validate explicit targets before prompting. An unsupported local version can be replaced in the wizard. */
export function resolveNode(choice, installed, pm, wizard) {
  const requested = choice === 'current' ? installed : (choice ?? installed);
  const node = nodeTarget(requested);
  if (!wizard && !installed && choice === undefined && pm === 'bun') {
    return nodeTarget(nodeMajors[0]);
  }
  if (!node && (choice !== undefined || !wizard)) {
    const reason =
      requested === undefined
        ? 'Node.js was not found'
        : `Unsupported Node.js version "${requested}"`;
    throw new Error(`${reason}. Use --node 22 (22.18+), 24 or 26.`);
  }
  return node;
}
