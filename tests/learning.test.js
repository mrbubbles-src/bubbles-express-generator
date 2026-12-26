import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { parseOptions } from '../cli/options.js';
import { renderProject } from '../cli/templates.js';
import { configure } from '../cli/ui.js';

const stages = ['minimal', 'http', 'routing', 'middleware', 'database', 'crud'];
const combinations = stages.flatMap((preset, index) =>
  (index < 4 ? ['no-db'] : ['mongo', 'pg']).flatMap((db) =>
    ['js', 'ts'].flatMap((language) =>
      ['npm', 'bun'].map((pm) => ({ preset, db, language, pm, index })),
    ),
  ),
);
const expressVersion = JSON.parse(
  readFileSync(new URL('../templates/base/package.json', import.meta.url), 'utf8'),
).dependencies.express;

describe('learning projects', () => {
  it.each(combinations)(
    '$preset, $db, $language, $pm',
    async ({ preset, db, language, pm, index }) => {
      const args = [
        'My Notes',
        '--learning',
        '--preset',
        preset,
        `--${db}`,
        `--${language}`,
        '--pm',
        pm,
      ];
      const config = await configure(parseOptions(args, {}), '24.6.1');
      const files = await renderProject(config.project, config);
      const pkg = JSON.parse(files.get('package.json'));
      const ts = language === 'ts';
      const pg = db === 'pg';
      const persistent = index >= 4;
      const entry = `src/server.${language}`;
      const server = files.get(entry);
      const readme = files.get('README.md');
      const runtime = pm === 'bun' ? 'bun' : 'node';
      const sources = ['src/server'];
      if (index >= 2) sources.push('src/routes/notes', 'src/controllers/notes');
      if (index >= 3) sources.push('src/middleware/validate-title', 'src/middleware/error-handler');
      if (persistent) sources.push('src/db/index', pg ? 'src/db/schema' : 'src/models/note');
      if (index === 5) sources.push('src/middleware/validate-id');
      const expected = [
        '.gitignore',
        '.nvmrc',
        'package.json',
        'README.md',
        ...sources.map((file) => `${file}.${language}`),
      ];
      if (persistent) expected.push('.env.example');
      if (ts) expected.push('tsconfig.json');
      if (pg) expected.push(`drizzle.config.${language}`);
      expect([...files.keys()].sort()).toEqual(expected.sort());
      expect(files.get('.nvmrc')).toBe('24.6.1\n');
      expect(pkg.name).toBe('my-notes');
      expect(pkg.allowScripts).toEqual(pm === 'npm' && pg ? { fsevents: false } : undefined);
      expect(pkg.engines.node).toBe('^24.0.0');
      expect(pkg.scripts.start).toBe(`${runtime} ${entry}`);
      expect(pkg.scripts.dev).toBe(`${runtime} --watch ${entry}`);
      expect(pkg.dependencies.express).toBe(expressVersion);
      const drivers = { 'no-db': [], mongo: ['mongoose'], pg: ['drizzle-orm', 'postgres'] };
      expect(Object.keys(pkg.dependencies).sort()).toEqual(['express', ...drivers[db]].sort());
      const tools = ts ? ['typescript', '@types/node', '@types/express'] : [];
      if (pg) tools.push('drizzle-kit');
      expect(Object.keys(pkg.devDependencies ?? {}).sort()).toEqual(tools.sort());
      if (ts) expect(pkg.devDependencies['@types/node']).toMatch(/^\^24\./);
      expect(Boolean(pkg.scripts.typecheck)).toBe(ts);
      expect(Boolean(pkg.scripts['db:migrate'])).toBe(pg);
      expect(Boolean(pkg.scripts['db:generate'])).toBe(pg);
      expect(server).toContain("app.get('/',");
      expect(server).toContain("app.listen(port, '127.0.0.1'");
      expect(server.includes('express.json()')).toBe(index > 0);
      expect(server.includes("app.post('/notes'")).toBe(index === 1);
      expect(server.includes("app.use('/notes', notesRouter)")).toBe(index >= 2);
      expect(server.includes('app.use(handleError)')).toBe(index >= 3);
      expect(server.includes('await connectDatabase()')).toBe(persistent);
      if (persistent) {
        expect(server.indexOf('await connectDatabase()')).toBeLessThan(
          server.indexOf('app.listen'),
        );
        const key = pg ? 'DATABASE_URL' : 'MONGO_DB_URI';
        expect(files.get('.env.example')).toBe(`${key}=\n`);
        expect(readme).toContain(key);
      }
      if (index >= 2) {
        const routes = files.get(`src/routes/notes.${language}`);
        expect(routes.includes('validateTitle')).toBe(index >= 3);
        expect(routes.includes('/:id')).toBe(index === 5);
        expect(routes.includes('router.patch')).toBe(index === 5);
        expect(routes.includes('router.delete')).toBe(index === 5);
      }
      expect(readme).toContain(`${pm} run dev`);
      expect(readme).toContain('## Your turn');
      expect(readme.includes('db:migrate')).toBe(pg);
      expect(readme.includes('typecheck')).toBe(ts);
      const all = [...files.values()].join('\n');
      expect(all).not.toMatch(
        /{{|\/health|\/ready|JWT_SECRET|Docker|helmet|pino|vitest|zod|CLAUDE\.md/i,
      );
      if (!persistent)
        expect(all).not.toMatch(/drizzle|mongoose|postgres|MONGO_DB_URI|DATABASE_URL/i);
      if (index === 0) expect(server).not.toMatch(/notes|json|use\(|post\(|Router|next\(/);
      if (!ts) expect(all).not.toMatch(/import type |RequestHandler|\.ts['"]/);
    },
  );
});
