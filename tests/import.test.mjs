import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formspreeRows, importRecords } from '../scripts/import.mjs';
test('CSV imports exclude partials, spam, permissions and private notes', () => {
  const rows = formspreeRows(
    '\uFEFFEmail,company,lead_stage,source,field_notes,_gotcha,message,is_spam\r\n' +
      'OWNER@Example.com,"River, Inc.",complete,Advertising,notes-v1,,"private\nnotes",false\r\n' +
      'a@example.com,,partial,,,,,\r\nb@example.com,,complete,,,bot,,\r\nc@example.com,,complete,,,,,true',
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, 'owner@example.com');
  assert.equal(rows[0].company, 'River, Inc.');
  assert.ok(!Object.hasOwn(rows[0], 'field_notes') && !Object.hasOwn(rows[0], 'message'));
});
test('first recorded source survives reversed exports and newer company details', () => {
  const rows = formspreeRows(
    'Work email,Submitted At,source,Company,utm_campaign,stage,mrr\nowner@example.com,2025-05-05,Review,Latest,abc,won,5000\nowner@example.com,2025-04-05,Guide,Old,first,won,8000',
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].source, 'Guide');
  assert.equal(rows[0].company, 'Latest');
  assert.equal(rows[0].utm_campaign, 'first');
  assert.ok(!rows[0].stage && !rows[0].mrr);
});
test('rejects malformed exports and files inside the website', async () => {
  assert.throws(() => formspreeRows('email,work email\na,b'));
  assert.throws(() => formspreeRows('email,brand\n"missing'));
  await assert.rejects(importRecords('package.json'), /outside/);
});
