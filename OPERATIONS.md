# SellTru | Sales and account operations

## Portable desk

Open SellTru-Desk.html in a modern desktop browser. It starts in a fictional demo. Open an account and try Call prep & drafts, Proposal, Kickoff or Monthly review. The document examples on the dashboard use sample data.

1. Choose Start my workspace. Add an account or import a Formspree CSV. Check names, permission to contact, stage and ownership against your records. The import cannot verify unsubscribes or deal status. Drafts need human review. Nothing in this file sends email or syncs with another device.
2. Give each opportunity an owner, next step and date. Open Weekly briefing to review open decisions, missed follow-ups and client renewals. Use Renewals to see monthly fees grouped by renewal date and filtered by owner. Past due means the renewal date has passed. Check the actual outcome before changing a client’s stage. The calendar file includes company names and a preparation reminder 30 days before each upcoming renewal when that reminder is still in the future. Import it privately and avoid repeated imports of changed dates.
3. From an account, use Proposal to set scope and fees. Confirm the market, proof, dates and amounts before printing. After signing, record the signed monthly fee, set a review and renewal, and build the kickoff plan. Share account access through marketplace invitations only.
4. Export each document before closing its editor. Review every page before sharing. Documents, draft files, CSVs and calendars are separate from the backup and may contain private information. Keep them in protected storage.
5. Save backup before closing or refreshing the tab. Verify the downloaded .selltru file, store its password in a password manager and use Open backup next time. There is no password recovery. Only saved account records are in this backup. Keep a single working copy and designate one operator to avoid conflicting edits.

## Developer setup

To regenerate the portable file after installing dependencies, run `node scripts/desk.mjs "$HOME/SellTru-Desk.html"` with an unused filename outside this repository.

Use a trusted workstation with Node 24 or Node 22.13+ and run `npm ci` from the project directory. Keep reports, CSV exports, credentials and the local database out of the site folder and out of Git. Never share or proxy the dashboard port. The website deploy does not publish these tools.

## Choose your workspace

- **Demo** — `npm run team:demo` opens a local service at http://127.0.0.1:4242 with fictional data. Changes last until the process exits.
- **Local** — On macOS, Linux or WSL run `npm run team:local` and open http://127.0.0.1:4244. Enter the short-lived unlock code printed by the server in that local dashboard. The database lives in `~/.selltru/accounts.sqlite`. Protect it with a private device account, full-disk encryption and secure backups. This is a single-workstation tool. Changes do not sync to Netlify and cannot stop live email.
- **Live** — After configuring the production endpoint, load `PIPELINE_ADMIN` from a secret manager and run `npm run team:live` at http://127.0.0.1:4243. Use the temporary local unlock code. The admin key stays server-side. Reserve this full-access mode for a designated operator. It does not provide separate employee logins or roles. Stop any server with Ctrl+C.

To start with existing inquiries, export a CSV from Formspree outside this repository. Review it for spam, existing clients and do-not-contact requests first. Stop the local server, then run

```sh
npm run team:local -- --import "$HOME/Downloads/inquiries.csv"
```

The importer accepts one email column, skips incomplete and spam-marked entries, and deduplicates by normalized email. It uses the earliest dated source and newer nonempty company details. Missing dates default to the import date. Contacts already saved in local mode are unchanged. Imported records start as new, even if a column says won. Reconcile their actual stages before outreach. No files, payment data, notes, email permissions or deal values are imported. This does not automatically enroll or contact anyone.

## Daily sales review

1. Check the Formspree inbox against the queue. Assign an owner and next action. Respond personally to completed inquiries within one business day. A public audit, clicked link or partial form is not a booked meeting.
2. Record replies manually as contacted. A signed Calendly invitee.created event marks a matching email booked. A signed cancellation of the last tracked invitation moves the opportunity to contacted and flags a review. Check the calendar, set a next step and mark Cancellation reviewed. A replacement booking clears this flag. Verify no-shows, unpaired events, changes of email and inbox replies manually. Stage changes away from new stop field notes for that address in live mode.
3. Set a proposal amount in monthly agency fees and a follow-up date. A signed deal needs a positive whole-dollar monthly retainer. Exclude media spend, one-time fees and uncollected estimates from signed revenue.
4. On a win, confirm the kickoff, access, baseline and approved plan. Assign the next monthly review and renewal. Use [the review guide](scripts/review.md) to prepare an offline report from validated financial data. A completed review saves notes and schedules the next review. Mark departed clients churned to remove their monthly fee from current retainers.
5. Review the Sources tab weekly. It groups first recorded source, channel and campaign. These are current recorded fees, not accounting receipts or proof a marketing channel caused the sale. Inspect booked calls, proposal history and losses alongside wins.

## Production connections

Do not paste keys into chat, pages or source code. Deploy with `FIELD_NOTES_LIVE` unset. Set the following in Netlify production Functions scope only. Redeploy after changes. Each secret must be independent. The handlers also require Netlify production context and a published deployment. Keep the signing secret stable so unsubscribe links and record lookup remain valid.

| Setting | Purpose |
|---|---|
| PIPELINE_SECRET | At least 32 random characters for record keys and signed email actions |
| PIPELINE_ADMIN | At least 32 random characters for the live dashboard |
| FORMSPREE_HOOK_KEY | At least 24 URL-safe random characters to authenticate intake |
| CALENDLY_SIGNING_KEY | Signing key for the Calendly subscription |
| RESEND_WEBHOOK_SECRET | Signing secret for Resend feedback events |
| RESEND_API_KEY | Resend sending credential |
| OPENAI_API_KEY | Optional AI audit generation, separate from field notes |

Use at least 24 characters for each provider key. Verify sending for audits@selltru.com with SPF, DKIM and DMARC. Monitor contact@selltru.com for replies. Configure each subscription below if supported by your provider plan. Require HTTPS. Do not include the Formspree webhook URL in shared logs.

- Formspree form xlgakqbq → `https://selltru.com/.netlify/functions/lifecycle?form=REPLACE_WITH_HOOK_KEY`. Verify a completed JSON submission appears once in live mode. Supported payloads include flat fields, data, submission and submission.data. Verify source and campaign. Existing leads are not backfilled. Reconcile missed webhooks manually.
- Calendly invitee.created and invitee.canceled → `https://selltru.com/.netlify/functions/lifecycle?calendly`. Include the team calendars handling these calls. Check the same address enters booked and stops follow-up.
- Resend email.bounced, email.complained and email.suppressed → `https://selltru.com/.netlify/functions/lifecycle?feedback`. Check signature verification and suppression. Test the unsubscribe flow and record requests received by phone or reply immediately.

## Email release checklist

Review copy, sender, consent, postal information, retention policy and the monitored reply inbox. Get approval for live sending before setting `FIELD_NOTES_LIVE=yes`. Use an isolated provider test setup and controlled addresses to verify a confirmation, one-click opt-out, booking, duplicate inquiry and bounce. Production links use selltru.com. Never import permission from previous inquiries. Do not test with real prospects.

After activation the optional checkbox appears only with all required configuration. Confirmation uses an explicit POST. Three notes follow roughly 1, 4 and 10 days after confirmation. Confirmation expires after seven days. A scheduled function checks every 15 minutes. Suppression is effective when the webhook or unsubscribe is processed. A delivery already in progress may still arrive. The worker pauses after uncertain retries or stale jobs. Monitor queue size, function duration, provider rate limits, complaints and failures. This implementation scans all contacts. Move to an indexed queue before scans approach the runtime limit. Remove the live switch and redeploy to pause. Keep the signing secret and webhook routes active for unsubscribe requests.

Readiness flags indicate configuration only. They do not prove payment, consent, provider delivery, or webhook health. Check `npm run verify:live` and the provider event logs. Run `npm test` and `npm run test:team` for isolated tests.
