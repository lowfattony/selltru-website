import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { reviewCss } from './review.mjs';

const asset = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
export function reviewBuilder() {
  const nonce = randomBytes(18).toString('base64');
  const core = asset('review-core.mjs').replace(/^export function /gm, 'function ');
  const code = `(() => {
 const example=${asset('review.example.json')};
 const theme=${JSON.stringify(reviewCss())};
 const nonce=${JSON.stringify(nonce)};
 ${core}
 ${asset('review-ui.js')}
 })();`.replace(/<\/script/gi, '<\\/script');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex,nofollow">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; font-src data:; frame-src 'self'">
<title>Monthly review builder | SellTru</title>
<style>${asset('review-builder.css').replace('FONT_DATA', readFileSync(new URL('../fonts/peptide/inter-tight-normal-400800.woff2', import.meta.url)).toString('base64'))}</style>
</head>
<body>
<header><div class="wrap">
<strong id="brand"></strong><span>Client reporting</span>
<div class="buttons">
<button id="new">New review</button>
<button id="sample">Example</button>
<button id="load">Open JSON</button>
<input type="file" hidden accept=".json,application/json" id="file">
<button id="save">Save JSON</button>
</div>
</div></header>
<main class="wrap">
<div class="heading"><div><div id="mode"></div><h1>Monthly review</h1></div>
<div class="buttons"><button id="preview" class="primary">Preview &amp; print</button><button id="export">Download HTML ↓</button></div></div>
<p class="hint">Edits stay in this tab. Save JSON to continue later. Download the finished HTML for your client or print a PDF from the preview.</p>
<div id="notice" aria-live="polite"></div>
<div class="workspace">
<aside>
<div class="summary">
<strong id="name"></strong>
<span id="month"></span>
<dl><dt>Net sales</dt><dd id="sales"></dd><dt>Ad spend</dt><dd id="spend"></dd><dt>Contribution</dt><dd id="net"></dd><dt>Margin</dt><dd id="pct"></dd></dl>
</div>
<nav aria-label="Review sections"></nav>
<p class="hint">Use approved, client-safe figures. Keep all downloaded files private.</p>
</aside>
<div>
<form autocomplete="off" novalidate spellcheck="false">
<div id="editor"></div>
<div class="actions">
<button id="previous" type="button">← Previous</button>
<button class="primary" type="button" id="next"></button>
</div>
</form>
</div>
</div>
</main>
<dialog aria-label="Client preview">
<div><b>Client preview</b><button id="close">Back to editor</button></div>
<iframe title="Printable monthly report" sandbox="allow-scripts allow-modals"></iframe>
</dialog>
<script nonce="${nonce}">${code}</script>
</body>
</html>
`;
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const target = process.argv[2];
  if (!target?.endsWith('.html')) throw new Error('Supply a new .html output file');
  writeFileSync(target, reviewBuilder(), { flag: 'wx', mode: 0o600 });
}
