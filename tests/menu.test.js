import { PassThrough } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';
import { isCancel, unicode } from '@clack/prompts';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createMenu } from '../cli/menu.js';

const question = {
  message: 'Database',
  options: [
    { value: 'none', label: 'No database', tip: 'Start immediately.' },
    { value: 'pg', label: 'PostgreSQL', tip: 'Store data in tables.' },
  ],
};

// Exercise Clack's real key handling. Keep only the output written since the last key.
function terminal(columns = 80, rows = 24) {
  const input = new PassThrough();
  const output = new PassThrough();
  Object.assign(output, { columns, rows, hasColors: () => true });
  const menu = createMenu({ input, output });
  function read(key) {
    if (key) input.write(key);
    // Clack can write a single frame in multiple chunks. Read the entire buffer.
    return stripVTControlCharacters(output.read(output.readableLength)?.toString() ?? '');
  }
  return { menu, read, output };
}

afterEach(() => vi.unstubAllEnvs());

describe('Shellby in choice menus', () => {
  it('reacts to the typed question mark on both keyboard layouts and follows the cursor', async () => {
    const { menu, read } = terminal();
    const result = menu.select(question);
    const first = read();
    expect(first).toContain('? Shellby tips');
    expect(first).not.toContain('Start immediately.');
    expect(read('ß')).not.toContain('Start immediately.');
    expect(read('/')).not.toContain('Start immediately.');
    expect(read('?')).toContain('Start immediately.');
    expect(read('\x1b[B')).toContain('Store data in tables.');
    expect(read('?')).toContain('? Shellby tips');
    expect(read('\r')).not.toContain('Shellby');
    expect(await result).toBe('pg');
  });

  it('shares visibility only within one wizard and leaves Space and Enter in control', async () => {
    const { menu, read } = terminal();
    const result = menu.select(question);
    read('?');
    read('\r');
    expect(await result).toBe('none');

    const extras = menu.multiselect({ ...question, required: false, initialValues: [] });
    expect(read()).toContain('Start immediately.');
    read('\x1b[B');
    read(' ');
    read('?');
    read('?');
    read('\r');
    expect(await extras).toEqual(['pg']);

    const fresh = terminal();
    const next = fresh.menu.multiselect({ ...question, required: false });
    expect(fresh.read()).not.toContain('Start immediately.');
    fresh.read('?');
    fresh.read('\r');
    expect(await next).toEqual([]);
  });

  it('lets Ctrl+C cancel while the tip is open', async () => {
    const { menu, read } = terminal();
    const result = menu.select(question);
    read('?');
    expect(read('\x03')).not.toContain('Shellby');
    expect(isCancel(await result)).toBe(true);
  });

  it('uses the space available and switches to compact tips on resize', async () => {
    vi.stubEnv('TERM', 'xterm-256color');
    vi.stubEnv('NO_COLOR', undefined);
    vi.stubEnv('ACCESSIBLE', undefined);
    const { menu, read, output } = terminal();
    const result = menu.select(question);
    const full = read('?');
    if (unicode) expect(full).toContain('>_');
    output.columns = 40;
    const narrow = read('\x1b[B');
    expect(narrow).not.toContain('▀');
    expect(narrow).toContain('Store data in tables.');
    output.columns = 80;
    output.rows = 10;
    expect(read('\x1b[A')).not.toContain('▀');
    read('\r');
    expect(await result).toBe('none');
  });

  it.each([
    ['NO_COLOR', '1'],
    ['ACCESSIBLE', '1'],
    ['TERM', 'dumb'],
  ])('keeps the tip as plain text with %s', async (key, value) => {
    vi.stubEnv('TERM', 'xterm-256color');
    vi.stubEnv('NO_COLOR', undefined);
    vi.stubEnv(key, value);
    const { menu, read } = terminal();
    const result = menu.select(question);
    const frame = read('?');
    expect(frame).toContain('Shellby > Start immediately.');
    expect(frame).not.toContain('▀');
    read('\r');
    expect(await result).toBe('none');
  });
});
