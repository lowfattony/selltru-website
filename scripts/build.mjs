import { execFileSync } from 'node:child_process';
import { mkdirSync, copyFileSync, writeFileSync, readFileSync, lstatSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { load } from 'cheerio/slim';

// Publish only tracked website files. In particular, never ship private team exports,
// operator scripts, internal notes, source media, tests or the functions' source.
const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const site = new Set(
  tracked.filter((path) =>
    /^(?:[a-z\d-]+\.html|blog\/[a-z\d-]+\.html|css\/[\w.-]+\.css|js\/[\w.-]+\.js|selltru-sample-review\.pdf|favicon\.svg|sitemap\.xml|robots\.txt|llms\.txt|[a-f0-9]{32,64}\.txt|_redirects)$/.test(
      path,
    ),
  ),
);
const content = [...site]
  .filter((p) => /\.(html|css|js|xml|txt)$/.test(p))
  .map((p) => readFileSync(p, 'utf8'))
  .join('\n');
for (const path of tracked) {
  if (!/^(img|fonts)\/.*\.(avif|jpe?g|png|webp|svg|woff2)$/i.test(path)) continue;
  if (content.includes(path) || content.includes(encodeURI(path))) site.add(path);
}
for (const path of site) {
  if (!lstatSync(path).isFile()) throw new Error('Expected a regular file ' + path);
  if (!path.endsWith('.html')) continue;
  const $ = load(readFileSync(path, 'utf8'));
  for (const el of $('img[src],script[src],link[rel=stylesheet],link[rel=preload],a[href]').toArray()) {
    const url = new URL(el.attribs.src || el.attribs.href, 'https://selltru.com/' + path);
    if (url.hostname !== 'selltru.com' || url.pathname.startsWith('/.netlify/')) continue;
    const target = decodeURIComponent(url.pathname.slice(1)) || 'index.html';
    if (!site.has(target) && !site.has(target + '.html'))
      throw new Error(path + ' links to an unpublished file ' + target);
  }
}
for (const required of [
  'index.html',
  '_redirects',
  '404.html',
  'growth-plan.html',
  'sitemap.xml',
  'js/field-notes.js',
]) {
  if (!site.has(required)) throw new Error('Missing ' + required);
}
mkdirSync('dist', { recursive: true });
for (const f of readdirSync('dist', { recursive: true })) {
  const stat = lstatSync('dist/' + f);
  if (stat.isSymbolicLink() || (!stat.isDirectory() && !site.has(f) && f !== 'release.json'))
    throw new Error('Unexpected file in dist: ' + f);
}
for (const path of site) {
  mkdirSync('dist/' + dirname(path), { recursive: true });
  copyFileSync(path, 'dist/' + path);
}
const revision =
  process.env.COMMIT_REF || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const pages = [...site].filter((p) => p.endsWith('.html')).length;
writeFileSync('dist/release.json', JSON.stringify({ revision, pages }));
console.log('Public build:', pages, 'HTML files,', site.size, 'public files');
