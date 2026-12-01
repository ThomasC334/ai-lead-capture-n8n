// Lead-processing logic used by the n8n Code nodes.
// Kept in plain functions so it can be unit tested outside n8n.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const SPAM_PATTERNS = [/https?:\/\/\S+.*https?:\/\/\S+/i, /\b(viagra|casino|crypto giveaway|seo services)\b/i];
const URGENCY = ['this week', 'this month', 'later', 'unknown'];
const SCORES = ['Hot', 'Warm', 'Cold'];

/**
 * First name for the auto-reply: letters, apostrophes and hyphens only, at most 30 characters.
 * The reply goes to whatever address was typed in the form, so it must never carry links or other text from it.
 */
function greetingName(name) {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  const clean = first.replace(/[^\p{L}'-]/gu, '').slice(0, 30);
  return clean || 'there';
}

/** Capitalise each part of a name, keeping accents and hyphens intact. */
function tidyName(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
}

/**
 * Clean a raw form submission.
 * Returns { ok: true, lead } or { ok: false, reason } for leads that should be skipped.
 */
function cleanLead(raw) {
  const lead = {
    name: tidyName(raw && raw.name),
    email: String((raw && raw.email) || '').trim().toLowerCase(),
    message: String((raw && raw.message) || '').trim(),
  };
  if (!EMAIL_RE.test(lead.email)) return { ok: false, reason: 'invalid email' };
  if (lead.message.length < 3) return { ok: false, reason: 'empty message' };
  if (SPAM_PATTERNS.some((re) => re.test(lead.message))) return { ok: false, reason: 'spam' };
  lead.firstName = greetingName(lead.name);
  return { ok: true, lead };
}

/**
 * Parse and validate the AI step's reply.
 * The model must return JSON with exactly the agreed fields; anything else is rejected
 * so the workflow can retry once and then fall back to "Unscored".
 */
function parseAiReply(text) {
  let data;
  try {
    const body = String(text).trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
    data = JSON.parse(body);
  } catch {
    return { ok: false, reason: 'not JSON' };
  }
  const required = ['summary', 'need', 'budget', 'urgency', 'score'];
  for (const key of required) {
    if (typeof data[key] !== 'string' || !data[key].trim()) return { ok: false, reason: `missing ${key}` };
  }
  if (data.summary.split(/\s+/).length > 25) return { ok: false, reason: 'summary too long' };
  if (!URGENCY.includes(data.urgency)) return { ok: false, reason: 'bad urgency' };
  if (!SCORES.includes(data.score)) return { ok: false, reason: 'bad score' };
  return { ok: true, result: data };
}

/** Result used when the AI step fails twice: the lead is still saved and the owner alerted. */
function unscored(lead) {
  return {
    summary: lead.message.slice(0, 120),
    need: 'unknown',
    budget: 'not stated',
    urgency: 'unknown',
    score: 'Unscored',
  };
}

/** Build the owner alert email. */
function ownerAlert(lead, ai) {
  return {
    subject: `New lead: ${ai.score} - ${lead.name || lead.email}`,
    body: [
      `${ai.summary}`,
      '',
      `Name: ${lead.name || '(not given)'}`,
      `Email: ${lead.email}`,
      `Need: ${ai.need}`,
      `Budget: ${ai.budget}`,
      `Urgency: ${ai.urgency}`,
      '',
      `Message:\n${lead.message}`,
    ].join('\n'),
  };
}

/** Insert or update a lead in a list of sheet rows, matched by email. Returns the new rows. */
function upsertRow(rows, row) {
  const i = rows.findIndex((r) => r.email === row.email);
  if (i === -1) return [...rows, row];
  const copy = rows.slice();
  copy[i] = { ...rows[i], ...row };
  return copy;
}

/**
 * Spreadsheet formula-injection guard. Form data is untrusted: a value like =HYPERLINK(...) would run as a
 * formula in Google Sheets. Text starting with = + - @ tab or CR gets a leading apostrophe, so it is stored as text.
 */
function sheetSafe(value) {
  return typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? "'" + value : value;
}

/** Apply sheetSafe to every field of a row about to be written to a sheet. */
function sheetSafeRow(row) {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, sheetSafe(v)]));
}

module.exports = { greetingName, tidyName, cleanLead, parseAiReply, unscored, ownerAlert, upsertRow, sheetSafe, sheetSafeRow };
