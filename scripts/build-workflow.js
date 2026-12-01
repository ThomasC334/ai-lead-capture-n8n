// Builds workflow/lead-capture.json from src/lead.js, so the n8n Code nodes run
// exactly the logic the unit tests cover. Run: npm run build
const fs = require('node:fs');
const path = require('node:path');

const lib = fs
  .readFileSync(path.join(__dirname, '..', 'src', 'lead.js'), 'utf8')
  .replace(/module\.exports[\s\S]*$/, '');

const AI_PROMPT = [
  'You read new sales leads for a small business. Return JSON only, no other text:',
  '{ "summary": one sentence under 25 words, "need": what they want,',
  '  "budget": stated budget or "not stated",',
  '  "urgency": "this week" | "this month" | "later" | "unknown",',
  '  "score": "Hot" | "Warm" | "Cold" }',
  'Hot = clear need plus budget or urgency. Never invent details.',
].join('\n');

const code = (body) => `${lib}\n// ---- node logic ----\n${body}`;

const nodes = [
  {
    name: 'Form submitted',
    type: 'n8n-nodes-base.webhook',
    typeVersion: 2,
    position: [0, 300],
    notes: 'Protected by Header Auth: your form must send the secret header (see Setup Guide step 6).',
    parameters: { httpMethod: 'POST', path: 'new-lead', responseMode: 'onReceived', authentication: 'headerAuth' },
  },
  {
    name: 'Clean lead',
    type: 'n8n-nodes-base.code',
    typeVersion: 2,
    position: [220, 300],
    parameters: {
      jsCode: code(
        'const r = cleanLead($input.first().json.body || $input.first().json);\n' +
          'return [{ json: r.ok ? { valid: true, ...r.lead } : { valid: false, reason: r.reason } }];'
      ),
    },
  },
  {
    name: 'Valid lead?',
    type: 'n8n-nodes-base.if',
    typeVersion: 2,
    position: [440, 300],
    parameters: {
      conditions: {
        options: { caseSensitive: true, typeValidation: 'strict' },
        conditions: [{ leftValue: '={{ $json.valid }}', rightValue: true, operator: { type: 'boolean', operation: 'true', singleValue: true } }],
        combinator: 'and',
      },
    },
  },
  {
    name: 'AI summary and score',
    type: 'n8n-nodes-base.httpRequest',
    typeVersion: 4.2,
    position: [660, 200],
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 2000,
    onError: 'continueRegularOutput',
    notes: 'Uses a Header Auth credential (x-api-key). Swap for the OpenAI node if preferred.',
    parameters: {
      method: 'POST',
      url: 'https://api.anthropic.com/v1/messages',
      authentication: 'genericCredentialType',
      genericAuthType: 'httpHeaderAuth',
      sendHeaders: true,
      headerParameters: { parameters: [{ name: 'anthropic-version', value: '2023-06-01' }] },
      sendBody: true,
      specifyBody: 'json',
      jsonBody:
        '={{ JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 300, system: ' +
        JSON.stringify(AI_PROMPT) +
        ', messages: [{ role: "user", content: $json.message }] }) }}',
    },
  },
  {
    name: 'Check AI reply',
    type: 'n8n-nodes-base.code',
    typeVersion: 2,
    position: [880, 200],
    parameters: {
      jsCode: code(
        "const lead = $('Clean lead').first().json;\n" +
          'const reply = $input.first().json;\n' +
          "const text = reply.content && reply.content[0] ? reply.content[0].text : '';\n" +
          'const r = parseAiReply(text);\n' +
          'const ai = r.ok ? r.result : unscored(lead);\n' +
          'return [{ json: sheetSafeRow({ ...lead, ...ai, aiOk: r.ok, receivedAt: new Date().toISOString() }) }];'
      ),
    },
  },
  {
    name: 'Save to Leads sheet',
    type: 'n8n-nodes-base.googleSheets',
    typeVersion: 4.5,
    position: [1100, 200],
    retryOnFail: true,
    maxTries: 3,
    waitBetweenTries: 5000,
    onError: 'continueErrorOutput',
    parameters: {
      operation: 'appendOrUpdate',
      documentId: { __rl: true, mode: 'url', value: 'PASTE_YOUR_SHEET_URL' },
      sheetName: { __rl: true, mode: 'name', value: 'Leads' },
      columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: ['email'] },
      options: { cellFormat: 'RAW' }, // store values as plain text, never as formulas
    },
  },
  {
    name: 'Alert owner',
    type: 'n8n-nodes-base.gmail',
    typeVersion: 2.1,
    position: [1320, 120],
    parameters: {
      sendTo: 'PASTE_OWNER_EMAIL',
      subject: "={{ 'New lead: ' + $json.score + ' - ' + ($json.name || $json.email) }}",
      emailType: 'text',
      message:
        "={{ $json.summary + '\\n\\nName: ' + $json.name + '\\nEmail: ' + $json.email + '\\nNeed: ' + $json.need + '\\nBudget: ' + $json.budget + '\\nUrgency: ' + $json.urgency + '\\n\\nMessage:\\n' + $json.message }}",
    },
  },
  {
    name: 'Reply to lead',
    type: 'n8n-nodes-base.gmail',
    typeVersion: 2.1,
    position: [1320, 280],
    parameters: {
      sendTo: "={{ $('Clean lead').first().json.email }}",
      subject: 'Thanks for getting in touch',
      emailType: 'text',
      message:
        "={{ 'Hi ' + $('Clean lead').first().json.firstName + ',\\n\\nThanks for your message. You can book a time that suits you here: PASTE_BOOKING_LINK\\n\\nTalk soon.' }}",
    },
  },
  {
    name: 'Sheet failed: email full lead',
    type: 'n8n-nodes-base.gmail',
    typeVersion: 2.1,
    position: [1320, 440],
    parameters: {
      sendTo: 'PASTE_OWNER_EMAIL',
      subject: 'Automation needs attention: lead not saved',
      emailType: 'text',
      message: "={{ 'The Leads sheet could not be reached. Full lead below so nothing is lost.\\n\\n' + JSON.stringify($('Check AI reply').first().json, null, 2) }}",
    },
  },
];

const link = (to) => [{ node: to, type: 'main', index: 0 }];
const connections = {
  'Form submitted': { main: [link('Clean lead')] },
  'Clean lead': { main: [link('Valid lead?')] },
  'Valid lead?': { main: [link('AI summary and score'), []] },
  'AI summary and score': { main: [link('Check AI reply')] },
  'Check AI reply': { main: [link('Save to Leads sheet')] },
  'Save to Leads sheet': { main: [[...link('Alert owner'), ...link('Reply to lead')], link('Sheet failed: email full lead')] },
};

const workflow = { name: 'AI Lead Capture', nodes, connections, settings: { executionOrder: 'v1' } };
const out = path.join(__dirname, '..', 'workflow', 'lead-capture.json');
fs.writeFileSync(out, JSON.stringify(workflow, null, 2) + '\n');
console.log('wrote', path.relative(process.cwd(), out), `(${nodes.length} nodes)`);
