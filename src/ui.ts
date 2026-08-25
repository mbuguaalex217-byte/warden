/** Terminal rendering. Colour is disabled when not a TTY or when NO_COLOR is set. */
const on = process.stdout.isTTY && !process.env.NO_COLOR;
const c = (code: string) => (s: string) => (on ? `\x1b[${code}m${s}\x1b[0m` : s);

export const dim    = c('2');
export const bold   = c('1');
export const green  = c('38;5;42');
export const red    = c('38;5;203');
export const amber  = c('38;5;214');
export const blue   = c('38;5;75');
export const grey   = c('38;5;245');
export const white  = c('97');

export const W = 78;
export const rule  = (ch = '─') => dim(ch.repeat(W));
export const write = (s = '') => process.stdout.write(s + '\n');

export function header(title: string, subtitle?: string) {
  write();
  write(dim('┌' + '─'.repeat(W - 2) + '┐'));
  write(dim('│ ') + bold(white(title.padEnd(W - 4))) + dim(' │'));
  if (subtitle) write(dim('│ ') + grey(subtitle.padEnd(W - 4)) + dim(' │'));
  write(dim('└' + '─'.repeat(W - 2) + '┘'));
  write();
}

export function step(n: number, text: string) {
  write();
  write(dim(`  ${String(n).padStart(2, '0')} ─ `) + white(text));
}

export const badge = (decision: string) => {
  const pad = decision.padEnd(8);
  if (decision === 'ALLOW')    return green(`  ✓ ${pad}`);
  if (decision === 'DENY')     return red(`  ✗ ${pad}`);
  if (decision === 'ESCALATE') return amber(`  ⇧ ${pad}`);
  return grey(`  · ${pad}`);
};

/** Wrap to the panel width, indented, so long reasons stay readable. */
export function wrap(text: string, indent = 13): string {
  const width = W - indent;
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) { lines.push(line.trim()); line = w; }
    else line += ' ' + w;
  }
  if (line.trim()) lines.push(line.trim());
  return lines.map((l, i) => (i === 0 ? '' : ' '.repeat(indent)) + grey(l)).join('\n');
}

export const sleep = (ms: number) =>
  new Promise((r) => setTimeout(r, process.env.WARDEN_FAST ? 0 : ms));
