import { styleText } from 'node:util';
import { getColumns, wrapTextWithPrefix } from '@clack/core';
import { unicode } from '@clack/prompts';

// Each pair of pixel rows fits on one terminal line using Unicode half blocks.
const pixels = [
  '...ahhhhhhhhh...',
  '..agcccccccccg.y',
  '.ttgcpcccccpcg..',
  '.ttgcpcccccpcggg',
  '.tdgckcpcpckcgg.',
  '.ttgccccPccccg..',
  'ggtgagggggggyg..',
  '..tgggggggggg...',
  '....oos..oos....',
  '...rrrs..srrr...',
];
const colors = {
  a: 108,
  t: 66,
  g: 115,
  h: 157,
  c: 230,
  p: 53,
  P: 89,
  y: 221,
  o: 209,
  r: 203,
  s: 216,
  d: 23,
  k: 216,
};

function block(top, bottom) {
  if (!top && !bottom) return ' ';
  if (!top) return `\x1b[38;5;${bottom}m▄\x1b[0m`;
  const background = bottom ? `;48;5;${bottom}` : '';
  return `\x1b[38;5;${top}${background}m▀\x1b[0m`;
}

const portrait = [];
const tipColumn = 3 + pixels[0].length + 2; // Clack guide, portrait and gap.
for (let row = 0; row < pixels.length; row += 2) {
  const cells = [...pixels[row]].map((pixel, col) =>
    block(colors[pixel], colors[pixels[row + 1][col]]),
  );
  if (row === 6) cells.splice(6, 2, `\x1b[38;5;${colors.p};48;5;${colors.g}m>_\x1b[0m`);
  portrait.push(cells.join(''));
}

/** Keep the tip readable with limited space, screen readers and plain terminals. */
export function shellby(tip, { output, prefix, rows, accessible }) {
  const plain = accessible || !unicode || process.env.NO_COLOR || process.env.TERM === 'dumb';
  const name = plain ? 'Shellby' : styleText(['bold', 'green'], 'Shellby');
  if (!plain && output.hasColors?.(256) && getColumns(output) >= 62 && rows >= portrait.length) {
    const lines = wrapTextWithPrefix(output, tip, ' '.repeat(tipColumn)).split('\n');
    if (lines.length < portrait.length) {
      const text = [name, ...lines.map((line) => line.trimStart())];
      const offset = Math.floor((portrait.length - text.length) / 2);
      return portrait.map((face, i) => `${prefix}${face}  ${text[i - offset] ?? ''}`);
    }
  }
  const label = plain ? 'Shellby >' : `[•ᴗ•] ${name} ›`;
  return wrapTextWithPrefix(output, `${label} ${tip}`, prefix).split('\n');
}
