import {readFileSync, writeFileSync, realpathSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {dirname,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const read=(path)=>readFileSync(new URL(path,import.meta.url));
const brand='<span class="logo"><svg width="27" height="26" viewBox="0 0 41 38" aria-hidden="true"><path d="M0 34L5 21L14 17L8 34Z" fill="#75b4ff"/><path d="M11 34L19 13L29 8L19 34Z" fill="#317cff"/><path d="M22 34L33 4L41 1L30 34Z" fill="#084ce7"/></svg>SellTru</span>';
const header=(n,label)=>'<header>'+brand+'<span>'+label+'</span><span>0'+n+' / 03</span></header>';
const footer='<footer><span data-text="company"></span><span class="flag"></span><span data-text="date"></span></footer>';
export function builder(){
 const nonce=randomBytes(18).toString('base64');
 const css=read('proposal.css').toString().replace('TIGHT_FONT',read('../fonts/peptide/inter-tight-normal-400800.woff2').toString('base64')).replace('BODY_FONT',read('../fonts/peptide/inter-normal-400700.woff2').toString('base64'));
 return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; font-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="robots" content="noindex, nofollow">
<title>Proposal builder | SellTru</title>
<style>${css}</style>
</head>
<body>
<div id="toolbar">${brand}<span>Proposal builder</span>
<nav><button type="button" id="edit">Edit</button><button type="button" id="preview">Preview</button><button class="primary" id="print" type="button">Print / Save PDF</button></nav>
</div>
<div id="desk">
<aside><h1>Build a proposal</h1>
<p>Edits stay in this window. Save a private draft before closing. Share only the reviewed PDF.</p>
<div class="tools"><button id="new">New</button><button id="open">Open draft</button><input type="file" id="file" accept=".json" hidden><button id="save">Save draft</button></div>
<p role="status" id="message"></p>
<form id="builder" autocomplete="off">
<details open><summary>01 &nbsp; Decision &amp; scope</summary>
<label>Prepared for<input id="company" maxlength="54" required></label>
<label>Prepared on<input type="date" id="date" required min="2000-01-01" max="2099-12-31"></label>
<label>Marketplaces<select id="market"><option>Amazon &amp; Walmart</option><option>Amazon</option><option>Walmart</option></select></label>
<label>Starting point<select id="priority"><option value="profit">Improve ad profit</option><option value="launch">Expand to Walmart</option><option value="transition">Switch agencies</option></select></label>
<button type="button" class="inline" id="apply">Apply this plan to the text fields</button>
<label>Decision to make<textarea id="decision" maxlength="180" required></textarea></label>
<label>How to judge success<textarea id="measure" maxlength="130" required></textarea></label>
<label>Included work<textarea id="scope" maxlength="190" required></textarea></label>
<label>Scope limits<textarea id="limits" maxlength="140" required></textarea></label>
<label>Related case study<select id="proof"><option value="profit">Amazon · Ad efficiency</option><option value="launch">Walmart · Expansion</option><option value="peak">Amazon · Peak sales</option><option value="none">Omit case study</option></select></label>
</details>
<details><summary>02 &nbsp; First 90 days &amp; handoff</summary>
<label>Days 1–30<textarea id="start" maxlength="170" required></textarea></label>
<label>Days 31–60<textarea id="middle" maxlength="170" required></textarea></label>
<label>Days 61–90<textarea id="end" maxlength="170" required></textarea></label>
<label>SellTru responsibilities<textarea id="agency" maxlength="150" required></textarea></label>
<label>Client responsibilities<textarea id="client" maxlength="150" required></textarea></label>
<label>Approval rules<textarea id="approval" maxlength="140" required></textarea></label>
</details>
<details><summary>03 &nbsp; Fees &amp; next steps</summary>
<p>Use whole US dollars. Enter 0 for a channel with no planned media spend.</p>
<label>Monthly agency fee<input id="fee" type="number" min="1" max="999999" required></label>
<label>Amazon monthly media limit<input id="amazon" type="number" min="0" max="9999999" required></label>
<label>Walmart monthly media limit<input id="walmart" type="number" min="0" max="9999999" required></label>
<label>Proposed next step<textarea id="next" maxlength="165" required></textarea></label>
<label>SellTru contact<input id="contact" maxlength="62" type="email" required></label>
</details>
<label class="check"><input id="sample" type="checkbox">Mark as a fictional example</label>
<p>Print on US Letter with headers and footers off. Review every page before sharing.</p>
</form></aside>
<main id="pages" aria-label="Proposal preview">
<section>${header(1,'Proposal')}
<div class="intro">
<div class="mark">Prepared for <span data-text="company"></span></div>
<h2>Marketplace<br><em>growth plan.</em></h2>
<div class="market" data-text="market"></div>
<svg viewBox="0 0 260 230" aria-hidden="true"><g transform="translate(16 11)" fill="none" stroke-width="28" stroke-linejoin="round" stroke-linecap="round"><path stroke="#cadfff" d="M24 192V152L162 72V28"/><path stroke="#76b7ff" d="M91 216V172L208 105V50"/><path stroke="#0654fa" d="M157 235V192L258 134V62"/></g></svg>
</div>
<div><h3>The decision</h3><p data-text="decision"></p><p class="measure" data-text="measure"></p></div>
<div class="pair"><div><h3>Included work</h3><p data-text="scope"></p></div><div><h3>Scope limits</h3><p data-text="limits"></p></div></div>
<div class="example" id="evidence"><div><small id="caseMarket"></small><strong id="stat"></strong></div><div><p id="story"></p><a target="_blank" rel="noreferrer" id="caseLink">Read the case study →</a></div></div>
${footer}</section>
<section>${header(2,'Operating plan')}
<div><div class="mark">Proposed milestones</div><h2>The first <em>90 days.</em></h2></div>
<ol>
<li><div><small>Days 01–30</small><h3>Baseline</h3></div><p data-text="start"></p></li>
<li><div><small>Days 31–60</small><h3>Pilot</h3></div><p data-text="middle"></p></li>
<li><div><small>Days 61–90</small><h3>Review</h3></div><p data-text="end"></p></li>
</ol>
<div class="pair"><div><small>Ownership</small><h3>SellTru</h3><p data-text="agency"></p></div><div><small>Approvals</small><h3>Brand team</h3><p data-text="client"></p></div></div>
<div class="rule"><h3>Before a change goes live</h3><p data-text="approval"></p></div>
${footer}</section>
<section>${header(3,'Commercial terms')}
<div><div class="mark">Proposed investment · USD</div><h2>Fees &amp; <em>media.</em></h2></div>
<div class="numbers"><div><small>Monthly retainer</small><strong data-text="fee"></strong><p>Paid to SellTru</p></div><div><small>Monthly ad ceiling</small><strong data-text="media"></strong><p>Paid to marketplaces</p></div></div>
<table><thead><tr><th>Budget</th><th>Per month</th><th>3 months</th></tr></thead><tbody id="amounts"></tbody></table>
<p class="fine">The estimate assumes three full billing months at the same scope and budget limits. Actual ad charges depend on delivery. Inventory, fulfillment, taxes, marketplace fees and other third-party costs are separate.</p>
<div class="rule"><h3>Next step</h3><p data-text="next"></p><strong data-text="contact"></strong></div>
<p class="fine">For discussion only. Scope, fees, timing and permissions require a separate written agreement. Historical results do not guarantee future performance.</p>
${footer}</section>
</main></div>
<script nonce="${nonce}">${read('proposal.js').toString()}</script>
</body>
</html>
`;
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
 if(!process.argv[2])throw new Error('Choose a new output HTML file outside the website');
 const target=resolve(process.argv[2]), root=realpathSync(fileURLToPath(new URL('../',import.meta.url)));
 if(!target.endsWith('.html')||(realpathSync(dirname(target))+sep).startsWith(root+sep))throw new Error('Choose a new output HTML file outside the website');
 writeFileSync(target,builder(),{flag:'wx',mode:0o600});
}
