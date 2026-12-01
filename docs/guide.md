# Your lead automation: plain-English guide

## What it does for you

When someone fills in the form on your website, within about a minute:

1. You get an email titled **New lead: Hot** (or Warm, Cold) with a one-line summary and their details.
2. They get a friendly reply with your booking link.
3. They are added to your **Leads** sheet, so everyone is in one place.

## Every day

Nothing to do. Open the Leads sheet when you want to see everyone. Hot leads are worth a personal reply today.

## What the scores mean

- **Hot**: clear need plus a budget or a deadline. Reply personally today.
- **Warm**: real interest, details missing. Reply this week.
- **Cold**: browsing or vague. The automatic reply is usually enough.
- **Unscored**: the AI was unavailable. The lead is saved, so read it yourself.

## If something goes wrong

You'll get an email titled **Automation needs attention** with the lead's full details. Reply to the lead by
hand, then check:

1. Can you open the Leads sheet? If it was moved or renamed, put it back or update the link in n8n.
2. Is your AI account in credit? An empty balance makes every lead "Unscored".
3. In n8n, open **Executions** and look for red runs. The error message says which step failed.

## Limits

- The AI reads only the lead's message, nothing else of yours.
- It never invents details: if a budget isn't stated, it says "not stated".
- Spam and empty messages are skipped on purpose, with no reply sent.
