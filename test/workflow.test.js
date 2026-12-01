const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const wf = require('../workflow/lead-capture.json');

const byName = Object.fromEntries(wf.nodes.map((n) => [n.name, n]));

test('every connection points at a real node', () => {
  for (const [from, out] of Object.entries(wf.connections)) {
    assert.ok(byName[from], `missing source ${from}`);
    for (const branch of out.main) for (const c of branch) assert.ok(byName[c.node], `missing target ${c.node}`);
  }
});

test('no secrets in the workflow file', () => {
  const text = JSON.stringify(wf);
  assert.doesNotMatch(text, /sk-[a-z0-9-]{10,}/i);
  assert.doesNotMatch(text, /"x-api-key"\s*:\s*"[^"]+"/i);
});

test('Code nodes compile and run the tested logic', () => {
  const lead = { name: 'ann lee', email: 'ann@x.co', message: 'Need help this week, budget $500' };
  const ctx = {
    $input: { first: () => ({ json: { body: lead } }) },
  };
  const out = vm.runInNewContext(`(function(){${byName['Clean lead'].parameters.jsCode}})()`, ctx);
  assert.equal(out[0].json.valid, true);
  assert.equal(out[0].json.name, 'Ann Lee');

  const reply = { content: [{ text: 'not json' }] };
  const ctx2 = {
    $input: { first: () => ({ json: reply }) },
    $: () => ({ first: () => ({ json: out[0].json }) }),
  };
  const out2 = vm.runInNewContext(`(function(){${byName['Check AI reply'].parameters.jsCode}})()`, ctx2);
  assert.equal(out2[0].json.score, 'Unscored');
  assert.equal(out2[0].json.aiOk, false);
});

test('AI and sheet steps retry before failing', () => {
  assert.equal(byName['AI summary and score'].retryOnFail, true);
  assert.equal(byName['Save to Leads sheet'].maxTries, 3);
  assert.equal(byName['Save to Leads sheet'].onError, 'continueErrorOutput');
});

test('sheet step stores values as plain text and the row is formula-safe', () => {
  assert.equal(byName['Save to Leads sheet'].parameters.options.cellFormat, 'RAW');
  const lead = { name: 'x', email: 'x@y.co', message: '=1+1 please call' };
  const ctx = { $input: { first: () => ({ json: { content: [{ text: 'nope' }] } }) }, $: () => ({ first: () => ({ json: lead }) }) };
  const out = vm.runInNewContext(`(function(){${byName['Check AI reply'].parameters.jsCode}})()`, ctx);
  assert.equal(out[0].json.message, "'=1+1 please call");
});

test('webhook requires a secret header and the reply uses only the cleaned first name', () => {
  assert.equal(byName['Form submitted'].parameters.authentication, 'headerAuth');
  const reply = byName['Reply to lead'].parameters;
  assert.match(reply.message, /firstName/);
  assert.doesNotMatch(reply.message, /\$json\.name/);
});
