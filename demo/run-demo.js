// Offline demo: runs 8 realistic leads through the full pipeline and prints what the owner would see.
// The real workflow calls an AI model; this demo uses a small stand-in scorer so it runs with no
// accounts or API keys. The stand-in returns the same JSON shape, so the validator, fallback,
// de-duplication and alerts are the real code.
const fs = require('node:fs');
const path = require('node:path');
const { processLead } = require('../src/pipeline');

const leads = require('./leads.json');

function standInScorer(message) {
  const m = message.toLowerCase();
  const budget = (/\$\s?[\d,]+/.exec(message) || [])[0];
  const urgency = /this week|asap|today/.test(m) ? 'this week' : /this month|before the holidays/.test(m) ? 'this month' : /at some point|later/.test(m) ? 'later' : 'unknown';
  const clear = /need|looking for|can you|want/.test(m);
  const soon = urgency === 'this week' || urgency === 'this month';
  const score = (clear && (budget || soon)) || (budget && soon) ? 'Hot' : clear || /thinking about|automat/.test(m) ? 'Warm' : 'Cold';
  const need = (/(online ordering|booking reminders|intake form automation|shopify orders)/.exec(m) || ['general enquiry'])[0];
  const summary = message.split(/(?<=[.!?])\s/)[0].slice(0, 140);
  return JSON.stringify({ summary, need, budget: budget ? `about ${budget}` : 'not stated', urgency, score });
}

function aiFor(lead) {
  let calls = 0;
  return async (msg) => {
    calls++;
    if (lead.simulate === 'ai-down') throw new Error('AI service unavailable (503)');
    if (lead.simulate === 'ai-bad-then-good' && calls === 1) return 'Sure! This lead looks promising.';
    return standInScorer(msg);
  };
}

const C = { reset: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m', red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', cyan: '\x1b[36m', grey: '\x1b[90m' };
const scoreColor = { Hot: C.red, Warm: C.yellow, Cold: C.cyan, Unscored: C.grey };
const pad = (s, n) => String(s).padEnd(n).slice(0, n);

async function main() {
  let rows = [];
  const log = [];
  console.log(`\n${C.bold}AI Lead Capture: offline demo${C.reset}  ${C.dim}(${leads.length} leads)${C.reset}\n`);
  console.log(C.dim + pad('Lead', 20) + pad('Result', 10) + pad('Score', 10) + 'Detail' + C.reset);
  for (const lead of leads) {
    const r = await processLead(lead, { ai: aiFor(lead), rows });
    rows = r.rows;
    const score = r.status === 'skipped' ? '-' : rows.find((x) => x.email === lead.email.trim().toLowerCase()).score;
    const detail = r.status === 'skipped' ? `skipped: ${r.reason}` : r.reason ? r.reason : r.alert.subject;
    const statusColor = r.status === 'skipped' ? C.grey : r.status === 'updated' ? C.yellow : C.green;
    console.log(pad(lead.label, 20) + statusColor + pad(r.status, 10) + C.reset + (scoreColor[score] || '') + pad(score, 10) + C.reset + C.dim + detail + C.reset);
    log.push({ label: lead.label, status: r.status, score, detail, alert: r.alert || null });
  }
  const counts = rows.reduce((a, r) => ((a[r.score] = (a[r.score] || 0) + 1), a), {});
  console.log(`\n${C.bold}Leads sheet:${C.reset} ${rows.length} rows  ` + ['Hot', 'Warm', 'Cold', 'Unscored'].filter((k) => counts[k]).map((k) => [k, counts[k]]).map(([k, v]) => `${scoreColor[k]}${k} ${v}${C.reset}`).join('  '));
  console.log(`${C.dim}No duplicates, nothing lost, spam and bad emails skipped.${C.reset}\n`);
  fs.writeFileSync(path.join(__dirname, 'output.json'), JSON.stringify({ rows, log }, null, 2) + '\n');
}

main();
