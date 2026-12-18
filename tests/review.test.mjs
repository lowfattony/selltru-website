import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { load } from 'cheerio';
import { calculate, review } from '../scripts/review.mjs';

function sample() {
  return JSON.parse(readFileSync(new URL('../scripts/review.example.json', import.meta.url)));
}

test('review calculates contribution, weighted margin, forecast and year rollover', () => {
  const r = calculate(sample());
  assert.equal(r.current.contribution, 12900000);
  assert.equal(r.previous.contribution, 10400000);
  assert.equal(r.current.margin, (129 / 560) * 100);
  assert.equal(r.proposed, 7100000);
  assert.deepEqual(r.months, ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr']);
  assert.equal(r.stock[0].gap, 6);
  assert.equal(r.stock[0].shortage, 180);
  assert.equal(r.stock[1].shortage, 0);
});
test('zero activity is distinct from a healthy percentage or demand forecast', () => {
  const d = sample();
  d.channels.forEach((c) => (c.current.sales = 0));
  d.inventory[0].daily = 0;
  const r = calculate(d);
  assert.equal(r.current.margin, null);
  assert.equal(r.stock[0].cover, null);
  assert.equal(r.stock[0].shortage, null);
  assert.ok(r.current.contribution < 0);
  assert.doesNotMatch(review(d), /NaN|Infinity/);
});
test('no false shortage from decimal rates and no floating-point drift in costs', () => {
  const d = sample();
  d.channels[1].current.ads = 0.22;
  d.channels[0].current.ads = 0.11;
  Object.assign(d.inventory[0], { daily: 0.28, nextDays: 100, units: 28 });
  const r = calculate(d);
  assert.equal(r.current.ads, 33);
  assert.equal(r.stock[0].shortage, 0);
});
test('missing inputs and invalid dates stop generation', () => {
  for (const change of [
    (d) => delete d.sample,
    (d) => delete d.channels[0].current.fees,
    (d) => (d.review = '2026-02-29'),
    (d) => (d.agenda[0].minutes = 0),
    (d) => (d.channels[0].current.ads = -1),
    (d) => (d.channels[0].current.ads = 0.301),
    (d) => (d.inventory[0].units = 0.5),
    (d) => d.channels.push(d.channels[0]),
  ]) {
    const d = sample();
    change(d);
    assert.throws(() => calculate(d));
  }
});
test('offline review escapes supplied strings and embeds no raw client JSON or network targets', () => {
  const d = sample();
  d.sample = false;
  d.private = 'avoid this internal note';
  d.actions[0].task = '<img onerror="alert(1)">';
  d.brand = '</title><script>alert(1)</script>';
  const out = review(d),
    $ = load(out);
  assert.equal($('script').length, 1);
  assert.equal($('img,link,[src],form,iframe').length, 0);
  assert.equal($('a').filter((i, a) => !$(a).attr('href').startsWith('#')).length, 0);
  assert.match($('header').first().text(), /alert\(1\)/);
  assert.equal($('label span').first().text(), d.actions[0].task);
  assert.equal($('footer').length, 3);
  assert.doesNotMatch(out, /avoid this internal note|Fictional data/);
  assert.match(out, /default-src 'none'/);
});
