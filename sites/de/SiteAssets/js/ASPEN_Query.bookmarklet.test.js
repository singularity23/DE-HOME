// Tests for the ASPEN bookmarklet in "Aspen PN.html" (built from ASPEN_Query_current.js).
// The behaviour tests run the code decoded from the page's link, i.e. exactly what users install.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');
const { tokenizer, tokTypes } = require('acorn');

const SOURCE = path.join(__dirname, 'ASPEN_Query_current.js');
const PAGE = path.join(__dirname, '..', 'html', 'Aspen PN.html');
const builder = import('../../../../tools/build-aspen-bookmarklet.mjs');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Reads the link the way a browser runs it: HTML-unescape, then percent-decode. */
function pageBookmarklet () {
  const html = fs.readFileSync(PAGE, 'utf8');
  const href = html.match(/<a\s+id="output"[^>]*?\shref="([^"]*)"/)[1];
  return decodeURIComponent(href.replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
}

const HEADERS = ['DEVICE', 'RELAY', 'ELEMENT', 'SETTING', 'MEMO'];
const SEL_ROWS = [
  ['CSQ 12F72 X', 'SEL-351', '51P1P', '600', 'memo'],
  ['CSQ 12F72 X', 'SEL-351', '51P1C', '3', 'memo'],
  ['CSQ 12F72 X', 'SEL-351', '50P2P', '1200', 'memo'],
];

/** Fake ASPEN Query page: runQuery() replaces the grid source after `delay` ms. */
async function aspenPage (code) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="sql-editor"></div></body>', {
    url: 'https://kdcsswebp1.bchydro.bc.ca/Aspen/query',
    runScripts: 'outside-only',
  });
  const w = dom.window;
  w.alert = () => {};
  w.console = { log () {}, debug () {}, table () {}, error () {}, trace () {}, warn () {} };
  w._C1MVCCtrl5 = { _src: {} };
  w.queries = 0;
  w.plan = [];
  w.runQuery = () => {
    w.queries++;
    const { rows = [], delay = 50 } = w.plan.shift() ?? {};
    setTimeout(() => {
      w.resultGrid = { _cols: HEADERS.map(h => ({ _hdr: h })), _rows: rows.map(r => ({ _data: [...r] })) };
      w._C1MVCCtrl5._src = {};
    }, delay);
  };
  w.eval(code);
  await sleep(10);
  return w;
}

/** Types a feeder ID, chooses a status (or presses Enter) and waits for the final message. */
async function search (w, value, how = 'in-service', waitMs = 10000) {
  const input = w.document.getElementById('searchInput');
  input.value = value;
  input.dispatchEvent(new w.Event('input', { bubbles: true }));
  if (how === 'enter') input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  else w.document.getElementById(how).dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  const message = () => w.document.getElementById('warning').textContent;
  const end = Date.now() + waitMs;
  while (Date.now() < end && /^(Searching|Processing|No IN SERVICE)/.test(message())) await sleep(50);
  return message();
}

test('the page link is built from the current source', async () => {
  const { build } = await builder;
  const { page, updated } = build();
  assert.ok(page === updated, 'Aspen PN.html is out of date: run "npm run build:aspen"');
});

test('minifying keeps every token of the source', async () => {
  const { minify } = await builder;
  const tokens = code => [...tokenizer(code, { ecmaVersion: 'latest' })].map(t =>
    t.type === tokTypes.template ? code.slice(t.start, t.end).replace(/\s+/g, ' ') : code.slice(t.start, t.end));
  const source = fs.readFileSync(SOURCE, 'utf8');
  assert.deepEqual(tokens(pageBookmarklet()), tokens(source));
  assert.equal(pageBookmarklet(), minify(source));
});

test('injected CSS keeps the descendant selector and only styles the search box', async () => {
  const w = await aspenPage(pageBookmarklet());
  const css = w.document.getElementById('aspen-search-style').textContent;
  assert.match(css, /\.dropdown:focus-within \.dropdown-menu/);
  assert.doesNotMatch(css, /(^|[\s}])input:(in)?valid/);
});

test('a found feeder is rendered and can be downloaded', async () => {
  const w = await aspenPage(pageBookmarklet());
  w.plan = [{ rows: SEL_ROWS }];
  assert.equal(await search(w, 'CSQ 12F72'), 'Query Completed for [IN SERVICE] Settings');
  assert.equal(w.document.querySelectorAll('#tableContainer tbody tr').length, SEL_ROWS.length);
  assert.ok(w.document.getElementById('downloadButton'));
  assert.match(w.document.getElementById('sql-editor').textContent, /LIKE 'CSQ 12F72%'/);
});

test('Enter falls back to ISSUED settings when nothing is IN SERVICE', async () => {
  const w = await aspenPage(pageBookmarklet());
  w.plan = [{ rows: [] }, { rows: SEL_ROWS }];
  assert.equal(await search(w, 'CSQ 12F72', 'enter'), 'Query Completed for [ISSUED] Settings');
  assert.equal(w.queries, 2);
});

test('an empty or badly formatted feeder ID shows why, and runs no query', async () => {
  const w = await aspenPage(pageBookmarklet());
  assert.equal(await search(w, ''), 'Search value cannot be empty');
  assert.equal(await search(w, 'CSQ 99X'), 'Please use the correct format (e.g., ABC 12F123)!');
  assert.equal(w.queries, 0);
});

test('running the bookmarklet twice still runs one query per search', async () => {
  const code = pageBookmarklet();
  const w = await aspenPage(code);
  w.eval(code);
  await sleep(10); // handlers are attached after a microtask
  w.plan = [{ rows: SEL_ROWS }, { rows: SEL_ROWS }];
  await search(w, 'CSQ 12F72');
  await sleep(300);
  assert.equal(w.queries, 1);
  assert.equal(w.document.querySelectorAll('#aspen-search-container').length, 1);
});

test('rows with empty (null) values render instead of crashing', async () => {
  const w = await aspenPage(pageBookmarklet());
  w.plan = [{ rows: [['XYZ 12F01 A', 'ELECTRO-MECH', 'GE', 'IAC53', null]] }];
  assert.equal(await search(w, 'XYZ 12F01'), 'Query Completed for [IN SERVICE] Settings');
  assert.equal(w.document.querySelector('#tableContainer th').textContent, 'DEVICE');
});

test('a query that takes longer than 5 seconds still completes', { timeout: 20000 }, async () => {
  const w = await aspenPage(pageBookmarklet());
  w.plan = [{ rows: SEL_ROWS, delay: 6000 }];
  assert.equal(await search(w, 'CSQ 12F72', 'in-service', 15000), 'Query Completed for [IN SERVICE] Settings');
});

test('typing is uppercased even when the keystrokes come quickly', async () => {
  const w = await aspenPage(pageBookmarklet());
  const input = w.document.getElementById('searchInput');
  for (const value of ['c', 'cs', 'csq', 'csq 12f72']) {
    input.value = value;
    input.dispatchEvent(new w.Event('input', { bubbles: true }));
  }
  assert.equal(input.value, 'CSQ 12F72');
  assert.equal(w.document.getElementById('searchButton').disabled, false);
});

test('SQL generation only accepts feeder IDs, so quotes cannot reach the query', async () => {
  const w = await aspenPage(pageBookmarklet());
  assert.throws(() => w.AspenQuery.getSqlText("CSQ 12F72' OR '1'='1", 'IN SERVICE'));
  assert.throws(() => w.AspenQuery.getSqlText('CSQ 12F72', "IN SERVICE' --"));
  assert.deepEqual(
    [...w.AspenQuery.extractAndDecodeTripEquation('IDMT1 tIref,P> OR DTOC tI>>')],
    ['PHS Timed Overcurrent', 'PHS Definite Time STAGE 2']
  );
});
