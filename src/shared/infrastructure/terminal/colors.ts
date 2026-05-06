// Tiny ANSI helper. Auto-detects TTY so piped output (e.g. captured for logs)
// stays plain text. We avoid pulling chalk/picocolors to keep the bundle lean.

const ENABLED = (() => {
  if (process.env.NO_COLOR && process.env.NO_COLOR !== '') return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0') return true;
  return Boolean(process.stdout.isTTY);
})();

const wrap = (open: number, close: number) => (s: string) =>
  ENABLED ? `\x1b[${open}m${s}\x1b[${close}m` : s;

export const colors = {
  bold: wrap(1, 22),
  dim: wrap(2, 22),
  red: wrap(31, 39),
  green: wrap(32, 39),
  yellow: wrap(33, 39),
  cyan: wrap(36, 39),
  bgYellow: wrap(43, 49),
};
