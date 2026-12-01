# AI Lead Capture for n8n

Answer every website lead in under a minute, without touching anything.

![Workflow overview](docs/workflow.png)

A new form submission is cleaned, read by AI, scored **Hot / Warm / Cold**, saved to Google Sheets
(no duplicates), sent to the owner as a short alert, and answered with a booking link.

## How it works

| Step | What happens | Node |
|---|---|---|
| 1. Trigger | The website form posts to a webhook | Webhook |
| 2. Clean | Tidy names, check the email, drop spam and empty messages | Code |
| 3. AI | One-line summary, need, budget, urgency and score, as strict JSON | HTTP Request (Claude API) |
| 4. Check | Reject replies in the wrong format and fall back to "Unscored" | Code |
| 5. Save | Add the lead, or update the row if the email already exists | Google Sheets |
| 6. Alert | Email the owner: `New lead: Hot - Maria García-López` | Gmail |
| 7. Reply | Send the lead a friendly reply with a booking link | Gmail |

## Built to fail safely

| Problem | What the workflow does |
|---|---|
| AI service slow or down | Retries 3 times, then saves the lead as "Unscored" |
| AI answers in the wrong format | Rejected by the validator, lead saved as "Unscored" |
| Google Sheet unavailable | Retries 3 times, then emails the owner the full lead |
| Same person submits twice | Updates the existing row instead of adding a duplicate |
| Spam or empty message | Skipped, no alert, no reply |

## Try it

1. In n8n, choose **Import from file** and pick `workflow/lead-capture.json`.
2. Add your credentials in n8n (never in the file):
   - **Header Auth** for the AI step: name `x-api-key`, value your Anthropic API key
   - **Google Sheets** and **Gmail** OAuth
3. Replace the placeholders: `PASTE_YOUR_SHEET_URL`, `PASTE_OWNER_EMAIL`, `PASTE_BOOKING_LINK`.
4. Create a sheet tab named `Leads` with the headers:
   `email, name, message, summary, need, budget, urgency, score, aiOk, receivedAt`.
5. Point your website form at the webhook URL n8n shows you.

Prefer OpenAI? Swap the HTTP Request node for the OpenAI node and keep the same prompt; the validator does
not care which model wrote the JSON.

## Tested

The lead logic lives in [`src/lead.js`](src/lead.js) and is unit tested. The build script inlines the same code
into the n8n Code nodes, so what runs in n8n is what the tests check.

```bash
npm test   # rebuilds workflow/lead-capture.json, then runs 14 tests
```

Covered: normal leads, accents and emoji in names, invalid email, empty and spam messages, valid and
malformed AI replies (not JSON, bad score, missing field, summary too long), the Unscored fallback, the owner
alert, duplicate emails, broken connections and secrets accidentally left in the file.

See [docs/guide.md](docs/guide.md) for the plain-English owner guide that ships with this build.

## Need one built for your business?

This is a sample build by **Scout Studios**, made with Claude Code. I build automations like this for small
businesses, set up in your own accounts with a plain-English guide. Find Scout Studios on Upwork or Fiverr.

## License

MIT
