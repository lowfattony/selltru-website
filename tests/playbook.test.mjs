import {test} from 'node:test';
import assert from 'node:assert/strict';
import playbook from '../scripts/playbook.js';

test('fee movement accounts for a prior contract, repricing and churn', () => {
  const now = Date.now();
  const history = [
    {stage:'won', at:now-40*86400000, mrr:5000},
    {stage:'won', at:now-4, mrr:6000},
    {stage:'churned', at:now-3},
    {stage:'proposal', at:now-2},
    {stage:'won', at:now-1, mrr:7500},
  ];
  assert.deepEqual(playbook.movement([{history}],now), {leads:0,offers:1,wins:1,change:2500});
});

test('calendar exports omit contacts, past dates and closed sales, and fold UTF-8', async () => {
  const d={company:'🧭'.repeat(42)+', Inc.\r\nATTENDEE:bad',email:'private@example.org',
    stage:'won',reviewDate:'2026-01-01',followUp:'2026-02-01'};
  const events=playbook.dates([d,{...d,stage:'lost'},{...d,blocked:true}],'2026-01-02');
  assert.equal(events.length,1);
  const file=await playbook.calendar(events);
  assert.doesNotMatch(file,/private@example|\nATTENDEE|ORGANIZER|METHOD:REQUEST/);
  assert.ok(file.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  assert.match(file,/DTSTART;VALUE=DATE:20260201/);
  assert.ok(file.replaceAll('\r\n ','').includes('🧭'.repeat(42)+'\\, Inc.'));
});
