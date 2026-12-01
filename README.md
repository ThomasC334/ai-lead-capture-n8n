<p align="center"><img src="docs/banner.png" alt="AI Lead Capture: every lead answered in under a minute" width="100%"></p>

<p align="center">
  <img src="https://img.shields.io/badge/n8n-workflow-EA4B71?style=flat-square" alt="n8n">
  <img src="https://img.shields.io/badge/AI-Claude%20API-F2A93B?style=flat-square" alt="Claude API">
  <img src="https://img.shields.io/badge/tests-24%20passing-4ADE80?style=flat-square" alt="24 tests passing">
  <img src="https://img.shields.io/badge/runs%20offline-npm%20run%20demo-0B1626?style=flat-square" alt="offline demo">
  <img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT">
</p>

> **The problem:** a lead fills in your website form at 9:41. You see it at 3pm. They booked someone else at 10.
>
> **The fix:** this workflow reads the lead, works out how serious they are, saves them, tells you, and replies to them,
> all before you've finished your coffee. ☕

---

## ✨ See it run (no accounts needed)

```bash
npm run demo
```

<p align="center"><img src="docs/demo-terminal.png" alt="Demo run: 8 leads processed" width="90%"></p>

Eight realistic leads go in: a ready-to-buy bakery owner, a maybe, a tyre-kicker, a spammer, a typo'd email, a repeat
visitor, and two where the AI misbehaves on purpose. Every one lands in the right place.

## 🧭 The journey of one lead

```mermaid
flowchart LR
    A([📝 Form submitted]) --> B[🧹 Clean & check]
    B -->|spam / bad email| X([🗑️ Skipped quietly])
    B --> C{✨ AI reads it}
    C -->|valid JSON| D[📊 Save to Sheet]
    C -->|wrong format| C2[🔁 Ask again once]
    C2 -->|still wrong| U[🏷️ Mark Unscored]
    C -->|AI down x3| U
    U --> D
    D -->|new email| E[🆕 Add row]
    D -->|seen before| F[♻️ Update row]
    E & F --> G[📣 Alert owner]
    E & F --> H[✉️ Reply with booking link]
    D -->|sheet down x3| S[🚨 Email owner the full lead]
```

## 📬 What you actually get

**In your inbox, seconds later:**

<p align="center"><img src="docs/owner-alert.png" alt="Owner alert email: New lead: Hot" width="75%"></p>

**In your Leads sheet, sorted out for you:**

<p align="center"><img src="docs/leads-sheet.png" alt="Leads sheet with scores" width="95%"></p>

| Score | Means | What to do |
|---|---|---|
| 🔥 **Hot** | Clear need plus budget or deadline | Reply personally today |
| 🌤️ **Warm** | Real interest, details missing | Reply this week |
| ❄️ **Cold** | Browsing or vague | The auto-reply is enough |
| 🏷️ **Unscored** | AI was unavailable | Read it yourself; nothing was lost |

## 🛡️ Built for the bad days

Most automations work on the demo and break on a Tuesday. This one is designed around what goes wrong:

| 💥 What breaks | 🩹 What happens |
|---|---|
| AI service slow or down | Retries 3×, then saves the lead as **Unscored** and still alerts you |
| AI rambles instead of answering in JSON | Validator rejects it, asks once more, then falls back |
| Google Sheet unreachable | Retries 3×, then emails you the **entire lead** |
| Same person submits twice | Their row is **updated**, never duplicated |
| Spam or a broken email address | Skipped: no alert, no reply, no AI cost |
| Names like `José O'Neil-García 🌸` | Kept exactly, accents and emoji included |

## 🔒 Built safely

| Risk | Protection |
|---|---|
| Strangers posting to your webhook | The webhook requires a secret header (`X-Form-Secret`); without it n8n returns 403 |
| Formula injection (`=HYPERLINK(...)` typed into the form) | Values starting with `= + - @` are stored as text, and the Sheets step writes RAW values |
| Using your Gmail to send spam | The auto-reply uses only a cleaned first name, never links or text from the form |
| API keys leaking | Keys live in n8n credentials, never in the workflow file (a test checks this) |

<details>
<summary><b>🧠 The AI prompt (click to open)</b></summary>

```text
You read new sales leads for a small business. Return JSON only, no other text:
{ "summary": one sentence under 25 words, "need": what they want,
  "budget": stated budget or "not stated",
  "urgency": "this week" | "this month" | "later" | "unknown",
  "score": "Hot" | "Warm" | "Cold" }
Hot = clear need plus budget or urgency. Never invent details.
```

The reply is never trusted blindly: [`parseAiReply`](src/lead.js) checks every field, the allowed values and the
summary length before anything is saved.
</details>

## 🚀 Use it for real

1. In n8n: **Import from file** → `workflow/lead-capture.json`
2. Add credentials **in n8n, never in the file**: Header Auth on the webhook (`X-Form-Secret` = a long random secret), Header Auth for the AI step (`x-api-key` = your Anthropic key), Google Sheets, Gmail
3. Replace `PASTE_YOUR_SHEET_URL`, `PASTE_OWNER_EMAIL`, `PASTE_BOOKING_LINK`
4. Make a sheet tab called `Leads`
5. Point your website form at the webhook URL n8n gives you, sending the `X-Form-Secret` header. Done.

Prefer OpenAI? Swap the HTTP Request node for the OpenAI node and keep the prompt. The validator doesn't care who wrote the JSON.

## 🧪 How it's tested

```bash
npm test   # rebuilds the workflow from src/, then runs 24 tests
```

The trick: the n8n Code nodes are **generated from the same `src/lead.js` the tests cover**, so the logic running in
n8n is exactly the logic that passed. Tests cover clean leads, accents and emoji, spam, invalid emails, five kinds of
bad AI replies, the Unscored fallback, retries, duplicates, formula injection, the webhook secret, the safe reply
greeting, broken node connections, and secrets accidentally left in the workflow file.

<details>
<summary><b>📁 What's in the box</b></summary>

```
workflow/lead-capture.json   ← import this into n8n (9 nodes)
src/lead.js                  ← cleaning, validation, alerts, de-duplication
src/pipeline.js              ← the whole flow as one testable function
scripts/build-workflow.js    ← writes the n8n file from src/
demo/                        ← 8 sample leads and the offline demo
docs/guide.md                ← plain-English guide for the business owner
test/                        ← 24 tests
```
</details>

📖 The owner gets a [plain-English guide](docs/guide.md) too: what the scores mean, and what to do if something
breaks.

---

<p align="center">
<b>Want this for your business?</b><br>
This is a sample build by <b>Scout Studios</b>, made with Claude Code.<br>
I build automations like this in your own accounts, tested, with a plain-English guide.<br>
<b>Find Scout Studios on Upwork or Fiverr.</b>
</p>

<p align="center"><sub>MIT licensed · demo data is fictional</sub></p>
