import { stdin, stdout } from 'node:process';
import { styleText } from 'node:util';
import {
  getColumns,
  getRows,
  isCancel,
  MultiSelectPrompt,
  SelectPrompt,
  wrapTextWithPrefix,
} from '@clack/core';
import * as p from '@clack/prompts';

import { shellby } from './shellby.js';

function choice({ value, label = value, hint }, active, selected) {
  const multiple = Array.isArray(selected);
  const checked = multiple && selected.includes(value);
  // Checked boxes need a separate cursor, especially without colors.
  const arrow = p.unicode ? '› ' : '> ';
  const cursor = multiple ? (active ? arrow : '  ') : '';
  const empty = multiple ? p.S_CHECKBOX_INACTIVE : p.S_RADIO_INACTIVE;
  if (!active && !checked) return cursor + styleText('dim', `${empty} ${label}`);
  const mark = checked ? p.S_CHECKBOX_SELECTED : p.S_CHECKBOX_ACTIVE;
  const icon = multiple
    ? styleText(checked ? 'green' : 'cyan', mark)
    : styleText('green', p.S_RADIO_ACTIVE);
  const detail = hint ? styleText('dim', ` (${hint})`) : '';
  return `${cursor}${icon} ${active ? label : styleText('dim', label)}${detail}`;
}

function instructions(output, multiple, visible) {
  const toggle = styleText('green', visible ? '? Hide Shellby' : '? Shellby tips');
  let keys = multiple ? p.MULTISELECT_INSTRUCTIONS : p.SELECT_INSTRUCTIONS;
  if (getColumns(output) < (multiple ? 70 : 54)) {
    keys = [p.unicode ? '↑↓' : 'Up/Down', ...(multiple ? ['Space'] : []), 'Enter'];
  }
  return p.formatInstructionFooter(output, [...keys, toggle], true);
}

/** Keep Shellby inside Clack's redraw region so tips disappear with the current question. */
function renderMenu(prompt, message, multiple, visible) {
  const { output, state, options, cursor, value, accessible } = prompt;
  const guide = styleText('gray', p.S_BAR);
  const prefix = `${p.symbolBar(state)}  `;
  const title = wrapTextWithPrefix(output, message, prefix, `${p.symbol(state)}  `);
  const header = `${guide}\n${title}\n`;
  if (state === 'submit' || state === 'cancel') {
    const labels = options
      .filter((item) => (multiple ? value.includes(item.value) : value === item.value))
      .map((item) => item.label ?? item.value);
    const cancel = state === 'cancel';
    if (cancel && !labels.length) return header + guide;
    const answer = styleText(
      cancel ? ['strikethrough', 'dim'] : 'dim',
      labels.join(', ') || 'none',
    );
    return (
      header + wrapTextWithPrefix(output, answer, `${guide}  `) + (cancel ? `\n${guide}` : '')
    );
  }

  const footer = instructions(output, multiple, visible);
  const padding = header.split('\n').length + footer.length;
  const rows = getRows(output) - padding - options.length;
  const tips = visible
    ? shellby(options[cursor].tip, { output, prefix, rows, accessible })
    : [];
  const items = p.limitOptions({
    output,
    cursor,
    options,
    columnPadding: 3,
    rowPadding: padding + tips.length,
    style: (item, active) => choice(item, active, value),
  });
  return header + [...items.map((item) => prefix + item), ...tips, ...footer, ''].join('\n');
}

/** Share just the visibility flag between the choice menus of a single wizard. */
export function createMenu({ input = stdin, output = stdout } = {}) {
  let visible = false;
  async function run(Prompt, { message, ...options }) {
    const prompt = new Prompt({
      ...options,
      input,
      output,
      render() {
        return renderMenu(this, message, Prompt === MultiSelectPrompt, visible);
      },
    });
    // Match the character the terminal sends, independent of keyboard layout.
    prompt.on('key', (character) => {
      if (character === '?') visible = !visible;
    });
    const answer = await prompt.prompt();
    return isCancel(answer) ? p.CANCEL_SYMBOL : answer;
  }
  return {
    select: (options) => run(SelectPrompt, options),
    multiselect: (options) => run(MultiSelectPrompt, options),
  };
}
