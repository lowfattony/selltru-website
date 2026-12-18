import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {load} from 'cheerio';
import {builder} from '../scripts/proposal.mjs';

test('proposal is a self-contained three-page offline document',()=>{
 const $=load(builder());
 const js=$('script').text();
 assert.equal($('main section').length,3);
 assert.equal($('footer .flag').length,3);
 assert.equal($('[src],link').length,0);
 assert.match($('meta[http-equiv]').attr('content'),new RegExp('nonce-'+$('script').attr('nonce').replace(/[+]/g,'[+]')));
 assert.equal($('style').text().match(/data:font\/woff2;base64,/g)?.length,2);
 assert.doesNotMatch(js,/innerHTML|localStorage|fetch\(|XMLHttpRequest/);
 assert.match(js,/window\.prefillProposal/);
 for(const el of $('input,textarea,select').toArray()){
  assert.equal($('#'+el.attribs.id).length,1);
  if(el.attribs.type!=='file')assert.ok($(el).closest('label').length);
 }
 const results=load(readFileSync(new URL('../case-studies.html',import.meta.url),'utf8'));
 for(const anchor of ['acos-reduction','amazon-peak','walmart-scale']){
  assert.ok(js.includes(anchor));
  assert.equal(results('#'+anchor).length,1);
 }
});

test('CLI refuses to put a private proposal in the site',()=>{
 const result=spawnSync(process.execPath,['scripts/proposal.mjs','proposal.html'],{encoding:'utf8'});
 assert.notEqual(result.status,0);
 assert.match(result.stderr,/outside the website/);
});
