// Read-only deployment checks. No form submission, analytics or paid endpoints.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { load } from 'cheerio/slim';
import { createHash } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { EnvHttpProxyAgent, setGlobalDispatcher } from 'undici';

if (process.env.HTTPS_PROXY || process.env.https_proxy) setGlobalDispatcher(new EnvHttpProxyAgent());
const expected = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const base = 'https://selltru.com';
const pathList = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => (f.parentPath + '/' + f.name).replaceAll('\\', '/').replace(/^dist\//, ''));
const failures = [];
async function read(path, status = 200) {
  const r = await fetch(base + path, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if (r.status !== status) throw new Error('HTTP ' + r.status);
  return r;
}
const release = await (await read('/release.json')).json();
if (release.revision !== expected)
  throw new Error('Production is on ' + release.revision + ' instead of ' + expected);
console.log('Verified deployed commit', expected);
const routes = pathList.filter((p) => !['_redirects', 'release.json', '404.html'].includes(p));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const check = async (file) => {
  const local = readFileSync('dist/' + file);
  const path = file === 'index.html' ? '/' : ('/' + file).replace(/\.html$/, '');
  const r = await read(path);
  if (file.endsWith('.html')) {
    const fingerprint = (html) => {
      const $ = load(html);
      return JSON.stringify(
        ['title', 'h1', 'h2', 'footer'].map((q) => $(q).text().replace(/\s+/g, ' ').trim()),
      );
    };
    if (fingerprint(local) !== fingerprint(await r.text())) throw new Error('Unexpected page content');
  } else if (hash(local) !== hash(new Uint8Array(await r.arrayBuffer()))) throw new Error('Unexpected asset');
};
for (let i = 0; i < routes.length; i += 4) {
  await Promise.all(
    routes.slice(i, i + 4).map(async (f) => {
      try {
        await check(f);
      } catch (e) {
        failures.push([f, e.message]);
      }
    }),
  );
  await pause(150);
}
const missing = await read('/selltru-release-check-missing', 404);
if (load(await missing.text())('h1').text() !== load(readFileSync('dist/404.html'))('h1').text())
  failures.push(['404', 'Unexpected fallback']);
for (const [path, field] of [
  ['listing-status', 'automated'],
  ['lifecycle?enabled', 'enabled'],
]) {
  const flag = (await (await read('/.netlify/functions/' + path)).json())[field];
  if (typeof flag !== 'boolean') failures.push([path, 'Missing readiness flag']);
  console.log(path, flag);
}
console.log('Checked', routes.length, 'pages and assets plus 404. Failures', failures);
if (failures.length) process.exitCode = 1;
