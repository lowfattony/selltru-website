import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { load } from 'cheerio/slim';

test('pricing scenario counts the change in spend once and clears stale results', () => {
  const $ = load(readFileSync('marketplace-agency-pricing.html', 'utf8'));
  const fields = $('#st-price input')
    .toArray()
    .map(({ attribs }) => ({
      valueAsNumber: Number(attribs.value),
      validity: { valid: true },
      parentElement: { textContent: attribs.id },
    }));
  const nodes = {};
  const node = (key) =>
    (nodes[key] ??= {
      dataset: {},
      style: { setProperty() {} },
      addEventListener(name, callback) {
        this[name] = callback;
      },
      querySelector: node,
      querySelectorAll(selector) {
        return selector === 'input' ? fields : ['ec-gross', 'ec-marketing', 'ec-net'].map(node);
      },
    });
  runInNewContext(readFileSync('js/economics.js', 'utf8'), {
    document: { getElementById: node },
    window: { addEventListener() {} },
  });
  function check(target, marketing, net) {
    node('st-price').input();
    assert.equal(node('output').value, target);
    assert.equal(node('ec-marketing').textContent, marketing);
    assert.equal(node('ec-net').textContent, net);
  }
  check('$16,667', '$6,000', '$1,000');
  fields[2].valueAsNumber = 2500;
  check('$25,000', '$3,500', '-$1,500');
  fields[2].valueAsNumber = -5000;
  check('$0', '$11,000', '$6,000');
  fields[1].validity.valid = false;
  check('—', '—', '—');
  assert.equal(node('ec-print').disabled, true);
});
