#!/usr/bin/env node
/**
 * Builds the ASPEN bookmarklet from its source and writes it into the "Drag to Bookmarks" link.
 *
 *   Source: sites/de/SiteAssets/js/ASPEN_Query_current.js
 *   Target: sites/de/SiteAssets/html/Aspen PN.html  (the href of <a id="output">)
 *
 * Usage:
 *   node tools/build-aspen-bookmarklet.mjs           write the bookmarklet into the page
 *   node tools/build-aspen-bookmarklet.mjs --check   exit 1 if the page is out of date
 *
 * Minifying uses the acorn tokenizer rather than regular expressions, so strings, regexes and
 * template literals are never mangled. The earlier hand-made copy had dropped the space in the
 * CSS selector ".dropdown:focus-within .dropdown-menu", which changed its meaning.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenizer, tokTypes } from 'acorn';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SOURCE = path.join(ROOT, 'sites/de/SiteAssets/js/ASPEN_Query_current.js');
export const PAGE = path.join(ROOT, 'sites/de/SiteAssets/html/Aspen PN.html');
const LINK_RE = /(<a\s+id="output"[^>]*?\shref=")javascript:[^"]*(")/;

const isWordChar = ch => /[\w$\u0080-￿]/.test(ch);

/**
 * Removes comments and the whitespace between tokens. Inside template literals, line breaks
 * and the indentation around them become one space (SQL, CSS and HTML do not care); other
 * spacing inside strings is kept exactly.
 * @param {string} source JavaScript source.
 * @returns {string} One-line code.
 */
export function minify (source) {
  let out = '';
  let prevType = null;
  for (const token of tokenizer(source, { ecmaVersion: 'latest', allowHashBang: true })) {
    let text = source.slice(token.start, token.end);
    if (token.type === tokTypes.template) {
      // "--" starts a SQL line comment. Joining lines would make it swallow the rest of the query.
      if (text.includes('--')) throw new Error(`Template literal at offset ${token.start} contains "--"; keep it on one line or remove it.`);
      text = text.replace(/[ \t]*\r?\n\s*/g, ' ');
    }
    const prev = out.at(-1) ?? '';
    const next = text[0] ?? '';
    // Never pad inside a template literal: around its text, or before a "${".
    const insideTemplate = prevType === tokTypes.template || prevType === tokTypes.backQuote ||
      token.type === tokTypes.template || token.type === tokTypes.dollarBraceL;
    const needsSpace = !insideTemplate &&
      ((isWordChar(prev) && isWordChar(next)) ||
        (prev === '+' && next === '+') || (prev === '-' && next === '-') ||
        (prev === '/' && (next === '/' || next === '*')));
    out += (needsSpace ? ' ' : '') + text;
    prevType = token.type;
  }
  return out;
}

/**
 * Turns code into a value for an href attribute.
 * The browser percent-decodes a javascript: URL before running it, so "%" must be encoded
 * (otherwise a SQL pattern such as '%DE%' would turn into a different character).
 * @param {string} code One-line code starting with "javascript:".
 * @returns {string} Escaped attribute value.
 */
export function toHref (code) {
  if (!code.startsWith('javascript:')) throw new Error('Bookmarklet source must start with "javascript:"');
  if (/[\r\n\t]/.test(code)) throw new Error('Minified code still contains a line break or tab');
  return code.replace(/%/g, '%25').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/** @returns {{page: string, updated: string}} Current page HTML and the page with a fresh bookmarklet. */
export function build () {
  const page = fs.readFileSync(PAGE, 'utf8');
  if (!LINK_RE.test(page)) throw new Error(`No <a id="output" href="javascript:..."> found in ${PAGE}`);
  const href = toHref(minify(fs.readFileSync(SOURCE, 'utf8')));
  return { page, updated: page.replace(LINK_RE, (_, start, end) => start + href + end) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { page, updated } = build();
  const rel = path.relative(ROOT, PAGE);
  if (process.argv.includes('--check')) {
    if (page !== updated) {
      console.error(`${rel} is out of date. Run: npm run build:aspen`);
      process.exit(1);
    }
    console.log(`${rel} is up to date.`);
  } else {
    fs.writeFileSync(PAGE, updated);
    console.log(`Wrote bookmarklet (${updated.length - page.length >= 0 ? '+' : ''}${updated.length - page.length} chars) to ${rel}`);
  }
}
