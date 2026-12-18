import test from 'node:test';
import assert from 'node:assert/strict';
import { kickoffBuilder } from '../scripts/kickoff.mjs';

test('kickoff builder embeds its assets and isolates its script', () => {
  const html = kickoffBuilder();
  const nonce = html.match(/script-src 'nonce-([^']+)'/)[1];
  assert.ok(html.includes('<script nonce="' + nonce + '">'));
  assert.ok(!kickoffBuilder().includes(nonce));
  assert.match(html, /default-src 'none'/);
  assert.match(html, /data:font\/woff2;base64,/);
  assert.doesNotMatch(html, /https?:\/\/|\bfetch\(|localStorage|sessionStorage/);
  assert.match(html, /<\/html>\s*$/);
});

test('client workbook excludes draft fields and scripts', () => {
  const html = kickoffBuilder();
  assert.match(html, /window\.prefillKickoff/);
  const template = html.slice(html.lastIndexOf('<!doctype html>'), html.lastIndexOf('</html>\n`'));
  assert.ok(template.includes('${book.outerHTML}'));
  assert.doesNotMatch(template, /<script|<form|<aside|<input|<button/);
});
