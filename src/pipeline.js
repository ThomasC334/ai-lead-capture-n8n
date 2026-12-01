// The whole lead pipeline as one function, with the AI and storage passed in.
// n8n runs these same steps as nodes; this version lets you run and test the flow offline.
const { cleanLead, parseAiReply, unscored, ownerAlert, upsertRow, sheetSafeRow } = require('./lead');

/**
 * Process one raw form submission.
 * @param {object} raw            form fields: name, email, message
 * @param {object} deps
 * @param {(msg: string) => Promise<string>} deps.ai   returns the model's raw text reply; may throw
 * @param {object[]} deps.rows                          current sheet rows
 * @param {number} [deps.aiTries=2]                     1 try + 1 retry on a bad format
 * @returns {Promise<{status: string, rows: object[], alert?: object, reply?: object, reason?: string, aiAttempts: number}>}
 */
async function processLead(raw, { ai, rows, aiTries = 2 }) {
  const cleaned = cleanLead(raw);
  if (!cleaned.ok) return { status: 'skipped', reason: cleaned.reason, rows, aiAttempts: 0 };
  const lead = cleaned.lead;

  let result = null;
  let attempts = 0;
  let lastError = '';
  while (!result && attempts < aiTries) {
    attempts++;
    try {
      const parsed = parseAiReply(await ai(lead.message));
      if (parsed.ok) result = parsed.result;
      else lastError = parsed.reason;
    } catch (e) {
      lastError = e.message;
    }
  }
  const aiResult = result || unscored(lead);
  const isDuplicate = rows.some((r) => r.email === lead.email);
  const row = sheetSafeRow({ email: lead.email, name: lead.name, message: lead.message, ...aiResult });
  return {
    status: isDuplicate ? 'updated' : 'saved',
    rows: upsertRow(rows, row),
    alert: ownerAlert(lead, aiResult),
    reply: { to: lead.email, subject: 'Thanks for getting in touch' },
    aiAttempts: attempts,
    ...(result ? {} : { reason: `AI fallback: ${lastError}` }),
  };
}

module.exports = { processLead };
