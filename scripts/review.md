# Monthly marketplace review

Use Node 22 or newer from the repository root. The generator reads one local JSON file and embeds the site's font, CSS and chart controls. It makes no network calls and never sends the report. The sample uses fictional amounts and generic roles.

## Use the offline editor

Open the generated Review-Builder.html in a modern browser. Choose **New review** before entering client information. Editing the example always keeps its fictional label. Fill the five sections, including optional history if available. Enter the most recent prior month first in Trend history. Each additional row inserts an older month.

**Save JSON** downloads an editable file. Incomplete reviews are saved as drafts and can be reopened with **Open JSON**. Completed reviews use the same JSON format as the command-line tool. No state is saved automatically. Closing or refreshing the editor discards unsaved changes. Protect all files, including downloads.

Choose **Preview & print** to review each section. The print control is inside the preview. **Download HTML** produces a self-contained client report. Share only the reviewed output through your approved private channel. Keep the editor and editable JSON with the team.

To generate a new copy of the blank tool with its fictional example, run `node scripts/review-builder.mjs "$HOME/private/Review-Builder.html"`. No server, account, installation or internet access is needed to use that HTML file. When embedded by a trusted local team tool, `window.prefillReview({company, owner})` starts a new private review containing only those two values and the previous reporting month. The function returns false if the user chooses to preserve unsaved changes.

## Prepare a review from the command line

1. Create a private folder outside the repository. Copy `scripts/review.example.json` there. Replace every sample figure and line of commentary. Use `"sample": false` only when the account owner has reviewed the inputs.
2. Generate a fresh file. Both private input and report must stay outside this public site. Existing reports cannot be overwritten.

```sh
node scripts/review.mjs "$HOME/private/month.json" "$HOME/private/review.html"
```

3. Open the HTML in a browser locally. Check both months against settlement reports, fees and returns. Check that each proposed change, stop rule, approved budget and named owner is current. The generator calculates totals and ratios. It cannot verify narrative claims, dates or permissions against a marketplace account.
4. Use Print / PDF on US Letter at 100% with browser headers and footers off. Include backgrounds. The print chart always shows contribution. The action checklist is session-only. Printing preserves the current checks. Check each page before sharing since long client content can add pages. Store sign-off and any follow-up date in the private client record.

The report is a readable private document, without password protection or tracking. Only share it through a client-approved secure channel. Never include credentials, access tokens, private links, personal customer data or internal-only notes in the inputs.

## Input fields

All fields are required. Use calendar months, one timezone and consistent USD amounts. Enter money as nonnegative numbers in dollars with at most two decimal places. Calculations use integer cents. Displayed currency rounds to whole dollars.

| JSON field | What to provide |
| --- | --- |
| `sample`, `brand`, `month`, `lead` | Boolean sample flag, brand name, YYYY-MM reporting month and review owner |
| `overview`, `analysis`, `sources` | Decision summary, explanation of the financial change and client-safe source notes including data cutoff |
| `channels` | One to three unique channels, each with `name`, `previous`, `current`, `proposed` monthly ad dollars and `decision` explaining the allocation |
| `current`, `previous` | Four values per channel. `sales` is net sales after refunds and discounts. `goods` is landed cost of units sold. `fees` covers marketplace and fulfillment costs. `ads` is actual ad spend. Exclude fixed fees and retainers. Avoid counting a cost twice. |
| `history` | Zero to four earlier consolidated monthly totals using the same four fields, oldest first. End just before the previous calendar month. Use [] for a two-month report. |
| `safeguard` | Trigger to pause or revisit the budget test |
| `inventory`, `inventoryCall` | One to six rows and a recommended decision. Each row needs an `item` label, integer `units` available, average `daily` unit demand and integer `nextDays` until the next sellable replenishment. |
| `review`, `agenda` | Meeting date YYYY-MM-DD and one to five items each with `topic` and integer `minutes` |
| `actions` | One to six rows with `owner`, `task` and `due` date YYYY-MM-DD |

Contribution equals net sales minus goods, fees and ads. Portfolio margin uses total contribution divided by total net sales. Margin movement uses percentage points. Zero net sales leaves margin unavailable. Inventory coverage uses constant daily demand. Units short is demand through replenishment minus inventory, rounded up and floored at zero. Zero demand is marked unavailable. No forecast assumes that a proposed ad shift will deliver a specific return.
