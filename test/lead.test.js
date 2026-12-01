const test = require('node:test');
const assert = require('node:assert/strict');
const { greetingName, tidyName, cleanLead, parseAiReply, unscored, ownerAlert, upsertRow, sheetSafe, sheetSafeRow } = require('../src/lead');

const good = { name: '  maria  GARCÍA-lópez ', email: ' Maria@Bakery.COM ', message: 'I need online ordering this month, budget about $2,000.' };

test('normal lead is cleaned', () => {
  const r = cleanLead(good);
  assert.equal(r.ok, true);
  assert.equal(r.lead.name, 'Maria García-López');
  assert.equal(r.lead.email, 'maria@bakery.com');
});

test('accents and emoji survive', () => {
  assert.equal(tidyName('josé 😀 o\'neil'), 'José 😀 O\'Neil');
});

test('invalid email is skipped', () => {
  assert.deepEqual(cleanLead({ ...good, email: 'not-an-email' }), { ok: false, reason: 'invalid email' });
});

test('empty message is skipped', () => {
  assert.deepEqual(cleanLead({ ...good, message: '  ' }), { ok: false, reason: 'empty message' });
});

test('spam is skipped', () => {
  assert.equal(cleanLead({ ...good, message: 'Cheap SEO services for you' }).reason, 'spam');
  assert.equal(cleanLead({ ...good, message: 'see http://a.com and http://b.com' }).reason, 'spam');
});

test('valid AI reply is accepted, including a fenced one', () => {
  const json = '{"summary":"Bakery owner wants online ordering.","need":"online ordering","budget":"about $2,000","urgency":"this month","score":"Hot"}';
  assert.equal(parseAiReply(json).ok, true);
  assert.equal(parseAiReply('```json\n' + json + '\n```').result.score, 'Hot');
});

test('bad AI replies are rejected', () => {
  assert.equal(parseAiReply('Sure! Here is the lead...').reason, 'not JSON');
  assert.equal(parseAiReply('{"summary":"x","need":"y","budget":"z","urgency":"soon","score":"Hot"}').reason, 'bad urgency');
  assert.equal(parseAiReply('{"summary":"x","need":"y","budget":"z","urgency":"later","score":"Great"}').reason, 'bad score');
  assert.equal(parseAiReply('{"summary":"x","need":"y","urgency":"later","score":"Hot"}').reason, 'missing budget');
  const long = Array(30).fill('word').join(' ');
  assert.equal(parseAiReply(JSON.stringify({ summary: long, need: 'y', budget: 'z', urgency: 'later', score: 'Hot' })).reason, 'summary too long');
});

test('unscored fallback keeps the lead', () => {
  const u = unscored(cleanLead(good).lead);
  assert.equal(u.score, 'Unscored');
  assert.ok(u.summary.startsWith('I need online ordering'));
});

test('owner alert has score in subject and all details in body', () => {
  const lead = cleanLead(good).lead;
  const a = ownerAlert(lead, { summary: 's', need: 'n', budget: 'b', urgency: 'this month', score: 'Hot' });
  assert.equal(a.subject, 'New lead: Hot - Maria García-López');
  assert.match(a.body, /maria@bakery\.com/);
  assert.match(a.body, /Urgency: this month/);
});

test('same email twice updates instead of duplicating', () => {
  let rows = upsertRow([], { email: 'a@b.co', score: 'Cold' });
  rows = upsertRow(rows, { email: 'c@d.co', score: 'Warm' });
  rows = upsertRow(rows, { email: 'a@b.co', score: 'Hot' });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].score, 'Hot');
});

test('spreadsheet formulas from the form are stored as text', () => {
  for (const bad of ['=HYPERLINK("http://x","click")', '+1+1', '-2+3', '@SUM(A1)', '\t=1', '\r=1']) {
    assert.equal(sheetSafe(bad), "'" + bad);
  }
  assert.equal(sheetSafe('Normal message'), 'Normal message');
  assert.equal(sheetSafe(true), true);
  assert.deepEqual(sheetSafeRow({ name: '=cmd', budget: 'about $500' }), { name: "'=cmd", budget: 'about $500' });
});

test('auto-reply greeting cannot carry links or injected text', () => {
  assert.equal(greetingName('maría lópez'), 'maría');
  assert.equal(greetingName('Visit http://spam.example now'), 'Visit');
  assert.equal(greetingName('<b>WIN</b>'), 'bWINb');
  assert.equal(greetingName('http://spam.example'), 'httpspamexample'.slice(0, 30));
  assert.equal(greetingName('   '), 'there');
  assert.ok(greetingName('A'.repeat(80)).length <= 30);
  assert.equal(cleanLead(good).lead.firstName, 'Maria');
});
