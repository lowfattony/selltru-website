import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';

import { check, renderReview } from './review-core.mjs';
const file = (name) => new URL(name, import.meta.url);
export { calculate } from './review-core.mjs';

export function reviewCss() {
  return readFileSync(file('./review.css'), 'utf8').replace(
    'FONT_DATA',
    readFileSync(file('../fonts/peptide/inter-tight-normal-400800.woff2')).toString('base64'),
  );
}
export function review(data) {
  return renderReview(data, reviewCss(), randomBytes(18).toString('base64'));
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [source, target] = process.argv.slice(2);
  check(
    source && target && target.endsWith('.html'),
    'Run node scripts/review.mjs <private-input.json> <new-private-output.html>',
  );
  const root = realpathSync(file('../'));
  const outside = (p) => relative(root, p) === '..' || relative(root, p).startsWith('..' + sep);
  const input = realpathSync(source);
  check(
    input === realpathSync(file('./review.example.json')) || outside(input),
    'Keep private inputs outside this repository',
  );
  check(outside(realpathSync(dirname(resolve(target)))), 'Keep client outputs outside this repository');
  let data;
  try {
    data = JSON.parse(readFileSync(input, 'utf8'));
  } catch {
    throw new Error('Review input must be valid UTF-8 JSON');
  }
  writeFileSync(target, review(data), { flag: 'wx', mode: 0o600 });
}
