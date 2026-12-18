// Build the portable desk from public assets and fictional samples only.
// node scripts/desk.mjs /absolute/private/path/SellTru-Desk.html
import { build } from 'esbuild';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scripts, styles } from './team-tools.mjs';
import { builder } from './proposal.mjs';
import { reviewBuilder } from './review-builder.mjs';
import { kickoffBuilder } from './kickoff.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = await realpath(join(here, '..'));
const output = resolve(process.argv[2] || '/workspace/SellTru-Desk.html');
const target = join(await realpath(dirname(output)), basename(output));
if (target.startsWith(root + sep) || !target.endsWith('.html'))
  throw new Error('Choose an HTML filename outside the site.');
const read = (name) => readFile(join(here, name), 'utf8');
const font = async (name) =>
  'data:font/woff2;base64,' +
  (
    await readFile(
      join(root, 'fonts/peptide', name + '-normal-' + (name === 'inter' ? '400700' : '400800') + '.woff2'),
    )
  ).toString('base64');
// Node-only adapters are discarded. Bundle the same edits, transitions and CSV rules.
const bundled = await build({
  absWorkingDir: here,
  entryPoints: ['desk-app.js'],
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  bundle: true,
  write: false,
  minify: true,
  define: { 'import.meta.url': '""' },
  alias: { 'csv-parse/sync': 'csv-parse/browser/esm/sync' },
  plugins: [
    {
      name: 'offline',
      setup(b) {
        b.onResolve({ filter: /^node:/ }, (args) => ({ path: args.path, namespace: 'server-only' }));
        b.onLoad({ filter: /.*/, namespace: 'server-only' }, () => ({ contents: 'module.exports = {};' }));
      },
    },
  ],
});
const css = [await read('team.css'), await read('desk.css'), ...(await Promise.all(styles.map(read)))]
  .join('\n')
  .replaceAll('/tight.woff2', await font('inter-tight'))
  .replaceAll('/inter.woff2', await font('inter'));
const builders = {
  proposal: await builder(),
  review: await reviewBuilder(),
  kickoff: await kickoffBuilder(),
};
const js = [
  'window.selltruBuilders=' + JSON.stringify(builders),
  bundled.outputFiles[0].text,
  ...(await Promise.all(scripts.map(read))),
  await read('team-ui.js'),
]
  .join('\n;\n')
  .replaceAll(/<\/script/gi, '<\\/script');
const protection =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; connect-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; font-src data:; img-src data: blob:; frame-src 'self' about: blob:; form-action 'none'; base-uri 'none'\">";
const controls = await read('desk.shell');
const html = (await read('team.shell'))
  .replace('__MODE__', 'standalone')
  .replace('<link rel="stylesheet" href="/app.css" />', () => protection + '<style>' + css + '</style>')
  .replace('<script src="/app.js" defer></script>', '')
  .replace('</header>', () => '</header>' + controls)
  .replace('</body>', () => '<script>' + js + '</script></body>');
if (
  !html.includes('window.selltruBuilders=') ||
  !html.includes('id="desk-state"') ||
  !html.includes(protection)
)
  throw new Error('Incomplete desktop template');
await writeFile(target, html, { mode: 0o600, flag: 'wx' });
console.log('Wrote standalone dashboard to ' + target);
