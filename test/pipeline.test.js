const test = require('node:test');
const assert = require('node:assert/strict');
const { processLead } = require('../src/pipeline');

const lead = { name: 'ann lee', email: 'Ann@Shop.co', message: 'Need a booking system this week, budget $800.' };
const good = JSON.stringify({ summary: 'Wants a booking system.', need: 'booking', budget: '$800', urgency: 'this week', score: 'Hot' });

test('good lead is saved with the AI score', async () => {
  const r = await processLead(lead, { ai: async () => good, rows: [] });
  assert.equal(r.status, 'saved');
  assert.equal(r.rows[0].score, 'Hot');
  assert.equal(r.alert.subject, 'New lead: Hot - Ann Lee');
  assert.equal(r.reply.to, 'ann@shop.co');
  assert.equal(r.aiAttempts, 1);
});

test('AI wrong format once, then right: retried and scored', async () => {
  const replies = ['Sure! Looks good.', good];
  const r = await processLead(lead, { ai: async () => replies.shift(), rows: [] });
  assert.equal(r.rows[0].score, 'Hot');
  assert.equal(r.aiAttempts, 2);
  assert.equal(r.reason, undefined);
});

test('AI down: lead still saved as Unscored, with the reason', async () => {
  const r = await processLead(lead, { ai: async () => { throw new Error('503'); }, rows: [] });
  assert.equal(r.status, 'saved');
  assert.equal(r.rows[0].score, 'Unscored');
  assert.match(r.reason, /AI fallback: 503/);
  assert.match(r.alert.subject, /Unscored/);
});

test('same email again updates the row', async () => {
  const first = await processLead(lead, { ai: async () => good, rows: [] });
  const again = await processLead({ ...lead, email: 'ANN@shop.co' }, { ai: async () => good, rows: first.rows });
  assert.equal(again.status, 'updated');
  assert.equal(again.rows.length, 1);
});

test('spam never reaches the AI', async () => {
  let called = false;
  const r = await processLead({ ...lead, message: 'Cheap SEO services!' }, { ai: async () => { called = true; return good; }, rows: [] });
  assert.equal(r.status, 'skipped');
  assert.equal(called, false);
});

test('a formula typed into the form reaches the sheet as plain text', async () => {
  const evil = { name: 'ann', email: 'ann@shop.co', message: '=HYPERLINK("http://evil.example","Need help this week")' };
  const r = await processLead(evil, { ai: async () => good, rows: [] });
  assert.ok(r.rows[0].message.startsWith("'="));
});
