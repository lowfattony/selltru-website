# SellTru website

Static site for [selltru.com](https://selltru.com). Netlify runs `npm run build` and publishes only `dist/`. Run the build from a Git checkout after staging new public files. The build excludes operator scripts, tests, internal documents, the redirected blog template, and unused media. Keep all client data outside this repository.

See [Operations](OPERATIONS.md) for the account dashboard, consent and booking webhooks, and monthly reviews. Run `npm run verify:live` from a clean checkout of the deployed commit to check the release marker, public content, assets and function readiness without submitting forms.

## Homepage listing audits

Netlify serves the public homepage and runs `netlify/functions/listing-audit.mjs` at
`/.netlify/functions/listing-audit`. Use Node 22 or newer, run `npm ci`, then
`npm test`. Tests simulate store pages, AI responses, Formspree and email. They make no billable calls or real sends.

To enable a live preview, add `OPENAI_API_KEY` and `RESEND_API_KEY` in Netlify's
environment settings, scoped to Functions and the relevant deploy context. Keep
them out of the repository and browser. Deploy the function and site together
after configuring the key. For local integration use `netlify dev` with the keys
in the process environment. On Netlify, missing provider keys switch the visitor experience to an explicitly labeled team review using Formspree. An offline response after an AI request asks the visitor to submit again for human follow-up. Static previews cannot generate audits.
Check provider billing, project spend alerts and the Netlify rate-limit rules
before a public launch. The function requests a limit of four calls per minute
per IP. This is not a global spending cap.

Verify selltru.com as a sending domain in Resend before testing with a mailbox
you control. The function emails the findings from audits@selltru.com, with
a private copy to contact@selltru.com as a backup. After Resend accepts the email,
the function submits the visitor email, marketplace, canonical listing URL and
product title to the existing Formspree form `xlgakqbq` with source
`Homepage AI listing audit`. Check that the submission appears in Formspree
during a live test. If submission fails, check the function logs and recover
the lead from the team inbox. The visitor address
is in the To field. This does not subscribe visitors to marketing or sync a CRM.
The API returns 202 only after Resend accepts the email. Acceptance does not
guarantee inbox delivery. Check Resend delivery events and both inboxes.
Resend and the mailboxes handle the address and report. Set retention and
provider spending limits accordingly.

Test a public US Amazon /dp/ASIN and Walmart /ip/ITEM_ID link in a deploy preview.
Verify the product title, quoted evidence, suggested changes, and booking link.
The function requests a canonical product URL without tracking parameters. If
the store requires a login, blocks the request or returns too little readable
copy, visitors can paste the public title and product details instead. Short
links need to be expanded in a browser first. Never enter private account data.

Only the marketplace name, title and copy go to the OpenAI Responses API
(gpt-4.1-mini, store disabled). The function does not persist the listing or
report. Provider retention policies still apply. Quotes are checked against
the input. AI suggestions still require review. The tool has no access to
private ad spend, conversion, stock levels or live seller accounts.

## IndexNow

Production deploys tell IndexNow which HTML pages changed so participating engines (including Bing) can recrawl them.

The key file is `f4a2be597f17994fe6ae0b11b38244eb.txt` at the site root. It contains only the key, with no newline. IndexNow checks it at `https://selltru.com/f4a2be597f17994fe6ae0b11b38244eb.txt`.

`netlify/plugins/indexnow` is a local Netlify Build plugin. Its `onSuccess` hook runs after the deploy is live:

1. It returns immediately unless `CONTEXT` is `production`. Deploy previews (`deploy-preview`) and branch deploys (`branch-deploy`) do not submit URLs.
2. It diffs HTML files against the previous commit (`git diff HEAD^ HEAD`). `GIT_DEPTH` is `2` so that parent exists. If the clone is still too shallow, the plugin runs `git fetch --deepen=1` once.
3. It maps those files to clean URLs on `https://selltru.com`. `index.html` becomes `https://selltru.com/`. Any other `path/page.html` becomes `https://selltru.com/path/page`, unless an exact `.html` rule in `_redirects` points elsewhere (for example `blog/_template.html` goes to `/blog`).
4. It POSTs `host`, `key`, `keyLocation`, and `urlList` to `https://api.indexnow.org/indexnow`.

A missing parent commit, a bad key file, a network error, or a non-success response is logged and does not fail the build.

`indexnow-ping.py` is a separate manual script. It uses the same key file, `f4a2be597f17994fe6ae0b11b38244eb.txt`.

To rotate the deploy key, add a new 32-character hex file at the root, put only the key in it, and set `keyFile` in `netlify.toml` to that filename.
