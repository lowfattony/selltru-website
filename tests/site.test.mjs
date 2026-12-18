import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { load } from 'cheerio';

function htmlFiles(directory) {
  return readdirSync(directory).filter(file => file.endsWith('.html'))
    .map(file => directory === '.' ? file : directory + '/' + file);
}

const pages = new Map();
for (const file of [...htmlFiles('.'), ...htmlFiles('blog')]) {
  const path = file === 'index.html' ? '/' : '/' + file.slice(0, -5);
  const $ = load(readFileSync(file));
  const ids = $('[id]').map((_, el) => el.attribs.id).get();
  const urls = $('a[href], img[src], script[src], link[rel="stylesheet"], link[rel="preload"]')
    .map((_, el) => el.attribs.href ?? el.attribs.src).get();
  pages.set(path, {
    ids: new Set(ids), urls,
    duplicate: ids.length !== new Set(ids).size,
    headings: $('h1').length,
    footers: $('footer').length,
    videos: $('video').length,
    structured: $('script[type="application/ld+json"]').map((_, el) => $(el).text()).get(),
    booking: $('a[href*="calendly.com/andrewd3/30min"], .calendly-inline-widget').length,
    audit: $('a[href="/#audit"], a[href="#audit"]').length,
  });
}

test('each page has a single heading and footer, unique IDs and parseable structured data', () => {
  for (const [path, page] of pages) {
    assert.equal(page.headings, 1, path);
    assert.equal(page.footers, 1, path);
    assert.equal(page.duplicate, false, path);
    for (const value of page.structured) assert.doesNotThrow(() => JSON.parse(value), path);
  }
});

test('local page links, assets and fragment targets resolve', () => {
  for (const [path, page] of pages) {
    for (const href of page.urls) {
      assert.ok(href.trim(), 'Empty destination on ' + path);
      const url = new URL(href, 'https://selltru.com' + path);
      if (url.hostname !== 'selltru.com') continue;
      const key = url.pathname.replace(/\.html$/, '');
      const target = pages.get(key);
      const message = path + ' → ' + href;
      assert.ok(target || existsSync('.' + decodeURIComponent(url.pathname)), message);
      if (target && url.hash) assert.ok(target.ids.has(decodeURIComponent(url.hash.slice(1))), message);
    }
  }
});

test('marketplace pages offer the AI audit and booking without video', () => {
  for (const [path, page] of pages) {
    assert.equal(page.videos, 0, path);
    if (path === '/peptide-brand-websites') continue;
    assert.ok(page.booking && page.audit, path);
  }
});

test('each growth plan pairs its decision with an inquiry option and a case study', () => {
  const $ = load(readFileSync('growth-plan.html'));
  const buttons = $('.plan-switch button');
  assert.equal(buttons.length, 3);
  assert.equal($('#plan-form [name=priority] option').length, buttons.length);
  buttons.each((index, button) => {
    const panel = $('#' + $(button).attr('aria-controls'));
    assert.equal(panel.find('li').length, 3);
    assert.equal(panel.attr('data-chart').split('|').length, 3);
    assert.equal($(button).text().trim(), $('#plan-interest option').eq(index).text().trim());
    assert.match(panel.find('.plan-proof').attr('href'), /^\/case-studies#/);
  });
});
